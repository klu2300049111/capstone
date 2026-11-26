"""Moving-average demand estimates. These are labelled estimates, not guaranteed predictions."""

from collections import defaultdict
from datetime import timedelta
from statistics import mean, pstdev

from django.utils import timezone

from core.models import StockMovement


def _daily_outbound(days=30):
    since = timezone.now() - timedelta(days=days)
    movements = StockMovement.objects.filter(timestamp__gte=since, quantity_change__lt=0).select_related('rack__product')
    by_rack = defaultdict(lambda: defaultdict(int))
    by_weekday = defaultdict(lambda: defaultdict(int))
    for movement in movements:
        local = timezone.localtime(movement.timestamp)
        units = -movement.quantity_change
        by_rack[movement.rack_id][local.date()] += units
        by_weekday[movement.rack_id][local.weekday()] += units
    return by_rack, by_weekday


def _confidence(samples):
    if len(samples) < 4:
        return 58
    avg = mean(samples) or 0
    if avg <= 0:
        return 62
    spread = pstdev(samples) / avg
    return int(max(55, min(92, round(90 - spread * 28))))


def build_forecasts(racks):
    by_rack, by_weekday = _daily_outbound(30)
    today = timezone.localtime(timezone.now()).date()
    rows = []
    for rack in racks:
        history = by_rack.get(rack.id, {})
        window = []
        for offset in range(1, 8):
            window.append(history.get(today - timedelta(days=offset), 0))
        avg = round(mean(window), 2) if any(window) else 0
        weekend = sum(by_weekday[rack.id][day] for day in (5, 6))
        weekday = sum(by_weekday[rack.id][day] for day in range(5))
        weekend_days = 8  # about 8 weekend days in 30
        weekday_days = 22
        weekend_rate = weekend / weekend_days
        weekday_rate = weekday / weekday_days
        weekend_factor = 1
        if weekday_rate > 0:
            weekend_factor = max(0.8, min(1.35, weekend_rate / weekday_rate))
        daily = avg or (0.4 if rack.product.category in ('Personal Care', 'Household Products') else 1)
        cover = round(rack.quantity / daily, 1) if daily else None
        target = max(rack.product.minimum_stock * 2, round(daily * 14))
        recommend = max(0, min(rack.capacity - rack.quantity, int(target - rack.quantity)))
        if rack.quantity <= rack.product.minimum_stock:
            recommend = max(recommend, min(rack.capacity - rack.quantity, rack.product.minimum_stock))
        risk = 'Low'
        if cover is None:
            risk = 'Low'
        elif cover <= 2:
            risk = 'High'
        elif cover <= 5:
            risk = 'Medium'
        rows.append({
            'rack': rack,
            'avg_daily': daily if avg else round(daily, 2),
            'measured_avg': avg,
            'cover_days': cover,
            'recommend': recommend,
            'confidence': _confidence(window),
            'risk': risk,
            'demand_7': int(round(daily * 7)),
            'demand_30': int(round(daily * 30)),
            'weekend_factor': round(weekend_factor, 2),
            'window': window,
        })
    rows.sort(key=lambda row: (row['cover_days'] is None, row['cover_days'] if row['cover_days'] is not None else 999))
    return rows


def forecast_series(rack, horizon=14):
    by_rack, by_weekday = _daily_outbound(30)
    history = by_rack.get(rack.id, {})
    today = timezone.localtime(timezone.now()).date()
    labels = []
    actual = []
    for offset in range(21, 0, -1):
        day = today - timedelta(days=offset)
        labels.append(day.strftime('%d %b'))
        actual.append(history.get(day, 0))
    window = actual[-7:] or [0]
    avg = mean(window) if any(window) else 0
    weekend = sum(by_weekday[rack.id][day] for day in (5, 6))
    weekday = sum(by_weekday[rack.id][day] for day in range(5)) or 1
    factor = max(0.85, min(1.3, (weekend / 8) / (weekday / 22))) if weekday else 1
    predicted = []
    upper = []
    lower = []
    future_labels = []
    for step in range(1, horizon + 1):
        day = today + timedelta(days=step)
        future_labels.append(day.strftime('%d %b'))
        value = avg * (factor if day.weekday() >= 5 else 1)
        predicted.append(round(value, 2))
        upper.append(round(value * 1.18, 2))
        lower.append(round(value * 0.82, 2))
    return {
        'labels': labels + future_labels,
        'actual': actual + [None] * horizon,
        'predicted': [None] * (len(actual) - 1) + [actual[-1] if actual else 0] + predicted,
        'upper': [None] * len(actual) + upper,
        'lower': [None] * len(actual) + lower,
        'history_labels': labels,
        'history': actual,
        'future_labels': future_labels,
        'future': predicted,
    }


def insight_lines(rows):
    lines = []
    soon = [row for row in rows if row['cover_days'] is not None and row['cover_days'] <= 2 and row['rack'].quantity > 0]
    if soon:
        row = soon[0]
        lines.append({
            'title': f'{row["rack"].product.name} may need replenishment within {row["cover_days"]} days',
            'detail': f'Average estimated depletion is {row["avg_daily"]} units/day and {row["rack"].quantity} units are on the rack. Estimate only.',
        })
    weekend = [row for row in rows if row['weekend_factor'] >= 1.12 and row['measured_avg'] >= 1]
    if weekend:
        row = max(weekend, key=lambda item: item['weekend_factor'])
        pct = round((row['weekend_factor'] - 1) * 100)
        lines.append({
            'title': f'{row["rack"].product.name} demand is higher on weekends',
            'detail': f'Weekend movement runs about {pct}% above weekdays in the demo history. Not a guaranteed forecast.',
        })
    growing = [row for row in rows if row['window'] and sum(row['window'][-3:]) > sum(row['window'][:3]) + 2]
    if growing:
        row = growing[0]
        lines.append({
            'title': f'{row["rack"].product.name} shows a short-term rise in movement',
            'detail': 'The last 3 days of estimated depletion are above the 3 days before them.',
        })
    calm = [row for row in rows if row['risk'] == 'Low' and row['rack'].product.category == 'Beverages']
    if calm:
        lines.append({
            'title': 'Beverage cover is currently comfortable',
            'detail': 'Most beverage racks are outside the high stockout-risk band on the moving-average estimate.',
        })
    if not lines:
        lines.append({
            'title': 'No near-term stockout stands out',
            'detail': 'Moving averages from the demo history do not flag a rack inside a 2-day cover window.',
        })
    return lines[:4]

"""Aggregations shared by the dashboard, analytics, sales, and forecast pages."""

from collections import defaultdict
from datetime import timedelta
from decimal import Decimal
from random import Random

from django.db.models import Sum
from django.utils import timezone

from core.models import HourlySnapshot, Product, SensorReading, StockMovement, StockPulse
from core.services.inventory import category_breakdown, get_state, store_totals


def local_label(dt, daily=False):
    stamp = timezone.localtime(dt)
    if daily:
        return stamp.strftime('%d %b')
    return stamp.strftime('%d %b %H:%M')


def _f(value):
    return float(value or 0)


def chart_for(range_key):
    now = timezone.now()
    if range_key == 'today':
        pulses = list(StockPulse.objects.order_by('-timestamp')[:60])
        if len(pulses) >= 2:
            pulses.reverse()
            return {
                'labels': [local_label(p.timestamp) for p in pulses],
                'stock': [p.total_stock for p in pulses],
                'depletion': [p.depletion for p in pulses],
                'restock': [p.restock for p in pulses],
                'value': [_f(p.inventory_value) for p in pulses],
                'grain': 'Live demo cycles',
            }
        since = now - timedelta(hours=18)
        snaps = list(HourlySnapshot.objects.filter(timestamp__gte=since).order_by('timestamp'))
    elif range_key in ('1h', '3h'):
        minutes = 60 if range_key == '1h' else 180
        pulses = list(
            StockPulse.objects.filter(timestamp__gte=now - timedelta(minutes=minutes))
            .order_by('-timestamp')[:minutes]
        )
        pulses.reverse()
        if pulses:
            return {
                'labels': [local_label(p.timestamp) for p in pulses],
                'stock': [p.total_stock for p in pulses],
                'depletion': [p.depletion for p in pulses],
                'restock': [p.restock for p in pulses],
                'value': [_f(p.inventory_value) for p in pulses],
                'grain': f'Live demo cycles · last {minutes} minutes',
            }
        snaps = list(
            HourlySnapshot.objects.filter(timestamp__gte=now - timedelta(minutes=minutes))
            .order_by('timestamp')
        )
        return _series(snaps, daily=False, grain=f'Hourly history · last {minutes} minutes')
    elif range_key == '24h':
        snaps = list(
            HourlySnapshot.objects.filter(timestamp__gte=now - timedelta(hours=24))
            .order_by('timestamp')
        )
        return _series(snaps, daily=False, grain='Hourly · last 24 hours')
    elif range_key == '7':
        snaps = list(HourlySnapshot.objects.filter(timestamp__gte=now - timedelta(days=7)).order_by('timestamp'))
        return _series(snaps, daily=False, grain='Hourly · last 7 days')
    elif range_key == '90':
        snaps = list(HourlySnapshot.objects.filter(timestamp__gte=now - timedelta(days=90)).order_by('timestamp'))
        return _daily(snaps, 'Daily · last 90 days')
    else:
        snaps = list(HourlySnapshot.objects.filter(timestamp__gte=now - timedelta(days=30)).order_by('timestamp'))
        return _daily(snaps, 'Daily · last 30 days')
    return _series(snaps, daily=False, grain='Hourly · recent store history')


def _series(snaps, daily, grain):
    return {
        'labels': [local_label(s.timestamp, daily=daily) for s in snaps],
        'stock': [s.total_stock for s in snaps],
        'depletion': [s.depletion for s in snaps],
        'restock': [s.restock for s in snaps],
        'value': [_f(s.inventory_value) for s in snaps],
        'grain': grain,
    }


def _daily(snaps, grain):
    buckets = {}
    for snap in snaps:
        key = timezone.localtime(snap.timestamp).date()
        bucket = buckets.setdefault(key, {'stock': 0, 'depletion': 0, 'restock': 0, 'value': 0})
        bucket['stock'] = snap.total_stock
        bucket['depletion'] += snap.depletion
        bucket['restock'] += snap.restock
        bucket['value'] = _f(snap.inventory_value)
    labels = [day.strftime('%d %b') for day in buckets]
    rows = list(buckets.values())
    return {
        'labels': labels,
        'stock': [row['stock'] for row in rows],
        'depletion': [row['depletion'] for row in rows],
        'restock': [row['restock'] for row in rows],
        'value': [row['value'] for row in rows],
        'grain': grain,
    }


def _fill_mock_history(series, count, now, step, stock, value, volatility, seed, label_kind, first_timestamp=None):
    data = {key: list(values) if isinstance(values, (list, tuple)) else values for key, values in series.items()}
    for key in ('labels', 'stock', 'depletion', 'restock', 'value'):
        if key in data and isinstance(data[key], list):
            data[key] = data[key][-count:]

    labels = data.get('labels', [])
    missing = max(0, count - len(labels))
    data['mocked_points'] = missing
    if not missing:
        return data

    stocks = data.get('stock', [])
    anchor_stock = stocks[0] if stocks else stock
    values = data.get('value', [])
    anchor_value = values[0] if values else value
    rng = Random(seed + int(anchor_stock))
    backwards = []
    previous_stock = anchor_stock
    for _ in range(missing):
        previous_stock = max(0, previous_stock + rng.randint(-volatility, volatility))
        backwards.append(previous_stock)
    mock_stock = list(reversed(backwards))
    value_per_unit = anchor_value / max(anchor_stock, 1)
    mock_value = [round(units * value_per_unit, 2) for units in mock_stock]
    volume_max = max(1, volatility * 3)
    mock_depletion = [rng.randint(0, volume_max) for _ in range(missing)]
    mock_restock = [rng.randint(0, volume_max) for _ in range(missing)]

    if labels and first_timestamp:
        anchor_time = first_timestamp
    elif labels:
        anchor_time = now - step * (len(labels) - 1)
    else:
        anchor_time = now + step
    mock_labels = []
    for index in range(missing):
        stamp = timezone.localtime(anchor_time - step * (missing - index))
        if label_kind == 'hourly':
            mock_labels.append(stamp.strftime('%d %b %H:%M'))
        elif label_kind == 'monthly':
            mock_labels.append(stamp.strftime('%b %Y'))
        else:
            mock_labels.append(stamp.strftime('%d %b'))

    data['labels'] = mock_labels + labels
    data['stock'] = mock_stock + stocks
    data['depletion'] = mock_depletion + data.get('depletion', [])
    data['restock'] = mock_restock + data.get('restock', [])
    if 'value' in data:
        data['value'] = mock_value + values
    return data


def _append_current_point(series, label, stock, value=None):
    if series['labels'] and series['labels'][-1] == label:
        series['stock'][-1] = stock
        if value is not None and 'value' in series:
            series['value'][-1] = value
        return
    series['labels'].append(label)
    series['stock'].append(stock)
    series['depletion'].append(0)
    series['restock'].append(0)
    if value is not None and 'value' in series:
        series['value'].append(value)


def _delta(current, previous):
    if not previous:
        return 0.0
    return round((current - previous) / previous * 100, 1)


def kpi_block():
    totals = store_totals()
    week_ago = timezone.now() - timedelta(days=7)
    previous = HourlySnapshot.objects.filter(timestamp__lte=week_ago).order_by('-timestamp').first()
    opening = HourlySnapshot.objects.order_by('timestamp').first()
    baseline = previous or opening
    stock_delta = _delta(totals['stock'], baseline.total_stock) if baseline else 0
    value_delta = _delta(_f(totals['value']), _f(baseline.inventory_value)) if baseline else 0
    low_delta = (totals['low'] - baseline.low_count) if baseline else 0
    empty_delta = (totals['empty'] - baseline.empty_count) if baseline else 0
    sparks = list(HourlySnapshot.objects.order_by('-timestamp')[:8])
    sparks.reverse()
    state = get_state()
    remaining = 0
    if state.next_tick and not state.paused:
        remaining = max(0, int((state.next_tick - timezone.now()).total_seconds()))
    return {
        'totals': totals,
        'stock_delta': stock_delta,
        'value_delta': value_delta,
        'low_delta': low_delta,
        'empty_delta': empty_delta,
        'categories': category_breakdown(totals['racks']),
        'product_count': Product.objects.count(),
        'sparks': {
            'stock': [s.total_stock for s in sparks],
            'value': [_f(s.inventory_value) for s in sparks],
        },
        'state': state,
        'remaining': remaining,
    }


def recent_activity(limit=8):
    movements = list(StockMovement.objects.select_related('rack', 'rack__product').order_by('-timestamp')[:limit])
    readings = list(SensorReading.objects.select_related('rack').order_by('-timestamp')[:4])
    rows = []
    for movement in movements:
        before = movement.quantity_after - movement.quantity_change
        direction = 'decreased' if movement.quantity_change < 0 else 'increased'
        rows.append({
            'kind': 'up' if movement.quantity_change > 0 else 'down',
            'title': movement.rack.product.name,
            'detail': f'{movement.rack.rack_id} {direction} from {before} to {movement.quantity_after} units · {movement.movement_type}',
            'time': local_label(movement.timestamp),
            'stamp': movement.timestamp.isoformat(),
        })
    for reading in readings:
        rows.append({
            'kind': 'sensor' if reading.successful else 'alert',
            'title': f'{reading.rack.sensor_id} {"reading" if reading.successful else "failed"}',
            'detail': f'{reading.measured_weight} kg · {"simulated" if reading.simulated else "hardware"} · {reading.quantity} units estimated',
            'time': local_label(reading.timestamp),
            'stamp': reading.timestamp.isoformat(),
        })
    rows.sort(key=lambda row: row['stamp'], reverse=True)
    return rows[:limit]


def outbound_by_rack(days):
    since = timezone.now() - timedelta(days=days)
    rows = (
        StockMovement.objects.filter(timestamp__gte=since, quantity_change__lt=0)
        .values('rack_id')
        .annotate(units=Sum('quantity_change'))
    )
    return {row['rack_id']: -int(row['units']) for row in rows}


def sales_summary(days=30):
    since = timezone.now() - timedelta(days=days)
    movements = StockMovement.objects.filter(timestamp__gte=since).select_related('rack__product')
    estimated_units = 0
    recorded_units = 0
    estimated_value = Decimal('0')
    recorded_value = Decimal('0')
    by_product = defaultdict(lambda: {'units': 0, 'value': Decimal('0'), 'name': '', 'category': ''})
    by_category = defaultdict(lambda: {'units': 0, 'value': Decimal('0')})
    by_day = defaultdict(lambda: {'estimated': 0, 'recorded': 0, 'value': Decimal('0')})
    by_hour = defaultdict(int)
    for movement in movements:
        if movement.quantity_change >= 0:
            continue
        units = -movement.quantity_change
        value = Decimal(units) * movement.rack.product.unit_price
        day = timezone.localtime(movement.timestamp).date()
        product = movement.rack.product
        slot = by_product[product.id]
        slot['name'] = product.name
        slot['category'] = product.category
        slot['units'] += units
        slot['value'] += value
        by_category[product.category]['units'] += units
        by_category[product.category]['value'] += value
        by_hour[timezone.localtime(movement.timestamp).hour] += units
        if movement.movement_type == 'Recorded sale':
            recorded_units += units
            recorded_value += value
            by_day[day]['recorded'] += units
        else:
            estimated_units += units
            estimated_value += value
            by_day[day]['estimated'] += units
        by_day[day]['value'] += value
    days_sorted = sorted(by_day)
    top = sorted(by_product.values(), key=lambda row: row['units'], reverse=True)[:8]
    return {
        'estimated_units': estimated_units,
        'recorded_units': recorded_units,
        'estimated_value': estimated_value,
        'recorded_value': recorded_value,
        'top': [
            {'name': row['name'], 'category': row['category'], 'units': row['units'], 'value': _f(row['value'])}
            for row in top
        ],
        'categories': [
            {'name': name, 'units': row['units'], 'value': _f(row['value'])}
            for name, row in sorted(by_category.items(), key=lambda item: item[1]['units'], reverse=True)
        ],
        'labels': [day.strftime('%d %b') for day in days_sorted],
        'estimated_series': [by_day[day]['estimated'] for day in days_sorted],
        'recorded_series': [by_day[day]['recorded'] for day in days_sorted],
        'value_series': [_f(by_day[day]['value']) for day in days_sorted],
        'hours': [f'{hour:02d}:00' for hour in range(24)],
        'hour_units': [by_hour[hour] for hour in range(24)],
    }


def build_analytics():
    now = timezone.now()
    totals = store_totals()
    racks = totals['racks']
    week = outbound_by_rack(7)
    month = outbound_by_rack(30)
    prior = outbound_by_rack(14)
    # prior window includes the latest week; subtract to approximate the previous week
    previous_week = {rack_id: max(0, prior.get(rack_id, 0) - week.get(rack_id, 0)) for rack_id in prior}
    product_rows = []
    category_out = defaultdict(int)
    category_stock = defaultdict(int)
    for rack in racks:
        outbound = week.get(rack.id, 0)
        outbound_month = month.get(rack.id, 0)
        category_out[rack.product.category] += outbound_month
        category_stock[rack.product.category] += rack.quantity
        product_rows.append({
            'id': rack.id,
            'rack': rack.rack_id,
            'name': rack.product.name,
            'category': rack.product.category,
            'stock': rack.quantity,
            'week': outbound,
            'month': outbound_month,
            'previous': previous_week.get(rack.id, 0),
            'value': _f(rack.inventory_value),
            'turnover': round(outbound_month / max(rack.quantity, 1), 2),
        })
    product_rows.sort(key=lambda row: row['week'], reverse=True)
    recent_pulses = list(
        StockPulse.objects.filter(timestamp__gte=now - timedelta(hours=1))
        .order_by('-timestamp')[:60]
    )
    recent_pulses.reverse()
    if recent_pulses:
        hourly = {
            'labels': [local_label(pulse.timestamp) for pulse in recent_pulses],
            'stock': [pulse.total_stock for pulse in recent_pulses],
            'depletion': [pulse.depletion for pulse in recent_pulses],
            'restock': [pulse.restock for pulse in recent_pulses],
            'value': [_f(pulse.inventory_value) for pulse in recent_pulses],
        }
        hourly_start = recent_pulses[0].timestamp
    else:
        hourly = {'labels': [], 'stock': [], 'depletion': [], 'restock': [], 'value': []}
        hourly_start = None
    _append_current_point(
        hourly, local_label(now), totals['stock'], _f(totals['value'])
    )
    hourly = _fill_mock_history(
        hourly, 60, now, timedelta(minutes=1), totals['stock'], _f(totals['value']),
        max(1, round(totals['stock'] * .004)), 41, 'hourly', hourly_start,
    )

    daily = chart_for('30')
    _append_current_point(
        daily, timezone.localtime(now).strftime('%d %b'), totals['stock'], _f(totals['value'])
    )
    daily_start = HourlySnapshot.objects.filter(
        timestamp__gte=now - timedelta(days=30)
    ).order_by('timestamp').values_list('timestamp', flat=True).first()
    daily = _fill_mock_history(
        daily, 30, now, timedelta(days=1), totals['stock'], _f(totals['value']),
        max(2, round(totals['stock'] * .015)), 73, 'daily', daily_start,
    )

    weekly = _weekly_buckets()
    local_now = timezone.localtime(now)
    current_week = (local_now.date() - timedelta(days=local_now.weekday())).strftime('%d %b')
    _append_current_point(weekly, current_week, totals['stock'])
    weekly_start = HourlySnapshot.objects.filter(
        timestamp__gte=now - timedelta(days=84)
    ).order_by('timestamp').values_list('timestamp', flat=True).first()
    weekly = _fill_mock_history(
        weekly, 12, now, timedelta(weeks=1), totals['stock'], _f(totals['value']),
        max(3, round(totals['stock'] * .04)), 109, 'weekly', weekly_start,
    )

    monthly = _monthly_buckets()
    _append_current_point(
        monthly, local_now.strftime('%b %Y'), totals['stock'], _f(totals['value'])
    )
    monthly_start = HourlySnapshot.objects.order_by('timestamp').values_list('timestamp', flat=True).first()
    monthly = _fill_mock_history(
        monthly, 12, now, timedelta(days=30), totals['stock'], _f(totals['value']),
        max(4, round(totals['stock'] * .065)), 151, 'monthly', monthly_start,
    )

    valuation = chart_for('90')
    _append_current_point(
        valuation, local_now.strftime('%d %b'), totals['stock'], _f(totals['value'])
    )
    valuation_start = HourlySnapshot.objects.filter(
        timestamp__gte=now - timedelta(days=90)
    ).order_by('timestamp').values_list('timestamp', flat=True).first()
    valuation = _fill_mock_history(
        valuation, 90, now, timedelta(days=1), totals['stock'], _f(totals['value']),
        max(2, round(totals['stock'] * .012)), 191, 'daily', valuation_start,
    )
    insights = _insights(product_rows, category_out, category_stock)
    return {
        'hourly': hourly,
        'daily': daily,
        'weekly': weekly,
        'monthly': monthly,
        'products': product_rows[:12],
        'fast': product_rows[:5],
        'slow': sorted(product_rows, key=lambda row: (row['week'], -row['stock']))[:5],
        'turnover': sorted(product_rows, key=lambda row: row['turnover'], reverse=True)[:8],
        'categories': category_breakdown(racks),
        'valuation': {'labels': valuation['labels'], 'value': valuation['value'], 'mocked_points': valuation['mocked_points']},
        'insights': insights,
        'stock': totals['stock'],
        'value': _f(totals['value']),
    }


def _weekly_buckets():
    snaps = list(HourlySnapshot.objects.filter(timestamp__gte=timezone.now() - timedelta(days=84)).order_by('timestamp'))
    buckets = {}
    for snap in snaps:
        local = timezone.localtime(snap.timestamp)
        key = local.date() - timedelta(days=local.weekday())
        bucket = buckets.setdefault(key, {'depletion': 0, 'restock': 0, 'stock': 0})
        bucket['depletion'] += snap.depletion
        bucket['restock'] += snap.restock
        bucket['stock'] = snap.total_stock
    keys = sorted(buckets)
    return {
        'labels': [day.strftime('%d %b') for day in keys],
        'depletion': [buckets[day]['depletion'] for day in keys],
        'restock': [buckets[day]['restock'] for day in keys],
        'stock': [buckets[day]['stock'] for day in keys],
    }


def _monthly_buckets():
    snaps = list(HourlySnapshot.objects.order_by('timestamp'))
    buckets = {}
    for snap in snaps:
        local = timezone.localtime(snap.timestamp)
        key = local.strftime('%b %Y')
        bucket = buckets.setdefault(key, {'depletion': 0, 'restock': 0, 'stock': 0, 'value': 0})
        bucket['depletion'] += snap.depletion
        bucket['restock'] += snap.restock
        bucket['stock'] = snap.total_stock
        bucket['value'] = _f(snap.inventory_value)
    return {
        'labels': list(buckets),
        'depletion': [row['depletion'] for row in buckets.values()],
        'restock': [row['restock'] for row in buckets.values()],
        'stock': [row['stock'] for row in buckets.values()],
        'value': [row['value'] for row in buckets.values()],
    }


def _insights(product_rows, category_out, category_stock):
    insights = []
    movers = [row for row in product_rows if row['previous'] or row['week']]
    if movers:
        def change(row):
            base = row['previous'] or row['week'] or 1
            return (row['week'] - row['previous']) / base
        falling = min(movers, key=change)
        pct = round(change(falling) * 100)
        if pct <= -10:
            insights.append({
                'title': f'{falling["name"]} movement is down {abs(pct)}% this week',
                'detail': 'Estimated from outbound stock movement versus the previous week. This is not verified POS sales.',
                'icon': 'trending-down',
            })
        rising = max(movers, key=change)
        rise = round(change(rising) * 100)
        if rise >= 10 and rising['name'] != falling['name']:
            insights.append({
                'title': f'{rising["name"]} demand estimate is up {rise}%',
                'detail': 'The latest week of depletion is ahead of the week before it.',
                'icon': 'trending-up',
            })
    if category_out:
        fastest = max(category_out, key=category_out.get)
        stock = category_stock.get(fastest) or 1
        turnover = round(category_out[fastest] / stock, 2)
        insights.append({
            'title': f'{fastest} has the highest 30-day turnover',
            'detail': f'About {category_out[fastest]} units moved against {stock} units currently on the floor (turnover {turnover}).',
            'icon': 'droplets',
        })
        slowest = min(category_out, key=category_out.get)
        if slowest != fastest:
            insights.append({
                'title': f'{slowest} is the calmest category',
                'detail': f'{category_out[slowest]} units left the racks over 30 days. Replenishment pressure is lower here.',
                'icon': 'shield-check',
            })
    urgent = [row for row in product_rows if row['week'] and row['stock'] and (row['stock'] / max(row['week'] / 7, 0.1)) <= 1]
    if urgent:
        row = urgent[0]
        insights.append({
            'title': f'{row["name"]} may need stock within a day',
            'detail': f'{row["stock"]} units remain and the last week averaged about {max(1, round(row["week"] / 7))} units a day. Estimate only.',
            'icon': 'timer',
        })
    if not insights:
        insights.append({
            'title': 'Floor movement is inside the recent range',
            'detail': 'No category is breaking away from its 30-day pattern in the current demo data.',
            'icon': 'shield-check',
        })
    return insights[:4]


def product_count():
    return Product.objects.count()

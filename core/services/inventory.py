"""Stock math and the single write path used by the simulator, forms, and a future device API."""

from datetime import timedelta
from decimal import Decimal, ROUND_HALF_UP

from django.db.models import Sum
from django.utils import timezone

from core.models import (
    Alert,
    HourlySnapshot,
    Product,
    Rack,
    SensorReading,
    SimulatorState,
    StockMovement,
    StockPulse,
    StoreSetting,
)

STOCK_ALERTS = ['Low Stock', 'Critical Stock', 'Out of Stock', 'Restock Required', 'Sensor Offline']


def estimate_quantity(measured, empty, unit_weight, capacity):
    measured = Decimal(measured)
    empty = Decimal(empty)
    unit_weight = Decimal(unit_weight)
    capacity = int(capacity)
    if unit_weight <= 0 or capacity <= 0:
        return 0
    raw = (measured - empty) / unit_weight
    rounded = int(raw.quantize(Decimal('1'), rounding=ROUND_HALF_UP))
    return max(0, min(capacity, rounded))


def weight_for_quantity(rack, quantity):
    quantity = max(0, min(rack.capacity, int(quantity)))
    weight = rack.empty_weight + (rack.product.unit_weight * Decimal(quantity))
    return weight.quantize(Decimal('0.001'))


def validate_weight(rack, weight):
    weight = Decimal(weight)
    if weight < rack.empty_weight - Decimal('0.250'):
        return False, 'Reading is below the empty-rack weight.'
    ceiling = rack.empty_weight + (rack.product.unit_weight * Decimal(rack.capacity) * Decimal('1.08'))
    if weight > ceiling:
        return False, 'Reading exceeds rack capacity. Rejected as an abnormal packet.'
    return True, ''


def get_settings():
    store = StoreSetting.objects.first()
    if store is None:
        store = StoreSetting.objects.create()
    return store


def get_state():
    state = SimulatorState.objects.first()
    if state is None:
        state = SimulatorState.objects.create(next_tick=timezone.now())
    return state


def cycle_interval():
    store = get_settings()
    return max(10, min(int(store.poll_interval or 60), 300))


def sync_alerts(rack):
    quantity = rack.quantity
    percent = rack.stock_percent
    if not rack.sensor_online:
        desired = ('Sensor Offline', 'Critical', f'{rack.rack_id} has stopped transmitting. Last known stock is {quantity} units.')
    elif quantity <= 0:
        desired = ('Out of Stock', 'Critical', f'{rack.product.name} on {rack.rack_id} is empty.')
    elif percent <= rack.critical_percent:
        desired = ('Critical Stock', 'Critical', f'{rack.product.name} is at {percent}% of rack capacity ({quantity} units).')
    elif percent <= rack.min_percent or quantity <= rack.product.minimum_stock:
        kind = 'Restock Required' if percent > rack.min_percent else 'Low Stock'
        desired = (kind, 'Warning', f'{rack.product.name} on {rack.rack_id} is approaching its reorder level ({quantity} units, {percent}%).')
    else:
        desired = None

    open_alerts = Alert.objects.filter(rack=rack, status='Open', alert_type__in=STOCK_ALERTS)
    if desired is None:
        open_alerts.update(status='Resolved')
        return None
    alert_type, severity, description = desired
    current = open_alerts.filter(alert_type=alert_type).first()
    if current:
        if current.description != description or current.severity != severity:
            current.description = description
            current.severity = severity
            current.save(update_fields=['description', 'severity'])
        open_alerts.exclude(pk=current.pk).update(status='Resolved')
        return current
    open_alerts.update(status='Resolved')
    return Alert.objects.create(
        rack=rack,
        alert_type=alert_type,
        severity=severity,
        description=description,
        status='Open',
    )


def flag_abnormal(rack, detail):
    if Alert.objects.filter(rack=rack, alert_type='Abnormal Weight Change', status='Open').exists():
        return
    Alert.objects.create(
        rack=rack,
        alert_type='Abnormal Weight Change',
        severity='Warning',
        description=f'{rack.rack_id}: {detail}',
        status='Open',
    )


def commit_weight(rack, weight, movement_type, *, simulated=True, battery=None, signal=None, note=''):
    """Validate a weight reading, derive quantity, and write the ledger. This is the hardware ingest path."""
    previous = rack.quantity
    weight = Decimal(weight).quantize(Decimal('0.001'))
    valid, reason = validate_weight(rack, weight)
    state = get_state()
    SensorReading.objects.create(
        rack=rack,
        measured_weight=weight,
        quantity=previous if not valid else estimate_quantity(weight, rack.empty_weight, rack.product.unit_weight, rack.capacity),
        successful=valid,
        simulated=simulated,
        note=note or reason,
    )
    if battery is not None:
        rack.battery = max(0, min(100, int(battery)))
    if signal is not None:
        rack.signal = max(0, min(100, int(signal)))
    rack.last_updated = timezone.now()

    if not valid:
        state.failed_readings += 1
        state.save(update_fields=['failed_readings'])
        rack.save()
        rack.refresh_status()
        flag_abnormal(rack, reason)
        sync_alerts(rack)
        return {'ok': False, 'reason': reason, 'quantity': rack.quantity, 'status': rack.status}

    implied = estimate_quantity(weight, rack.empty_weight, rack.product.unit_weight, rack.capacity)
    raw = (weight - rack.empty_weight) / rack.product.unit_weight
    if raw > rack.capacity:
        flag_abnormal(rack, 'Weight implies more units than the rack can hold. Quantity was capped.')
    rack.measured_weight = weight
    rack.save()
    rack.refresh_status()
    new_qty = rack.quantity
    state.successful_readings += 1
    state.save(update_fields=['successful_readings'])
    if new_qty != previous:
        StockMovement.objects.create(
            rack=rack,
            quantity_change=new_qty - previous,
            quantity_after=new_qty,
            movement_type=movement_type,
            simulated=simulated,
        )
    sync_alerts(rack)
    return {
        'ok': True,
        'quantity': new_qty,
        'previous': previous,
        'status': rack.status,
        'weight': float(weight),
        'simulated': simulated,
    }


def set_quantity(rack, quantity, movement_type, *, simulated=True):
    target = max(0, min(rack.capacity, int(quantity)))
    return commit_weight(rack, weight_for_quantity(rack, target), movement_type, simulated=simulated, battery=rack.battery, signal=rack.signal)


def store_totals(racks=None):
    racks = list(racks) if racks is not None else list(Rack.objects.select_related('product'))
    stock = 0
    value = Decimal('0')
    low = empty = offline = 0
    by_status = {key: 0 for key, _ in Rack.STATUS_CHOICES}
    for rack in racks:
        stock += rack.quantity
        value += rack.inventory_value
        by_status[rack.status] = by_status.get(rack.status, 0) + 1
        if rack.status in ('Low Stock', 'Critical'):
            low += 1
        elif rack.status == 'Empty':
            empty += 1
        elif rack.status == 'Sensor Offline':
            offline += 1
    return {
        'racks': racks,
        'stock': stock,
        'value': value.quantize(Decimal('0.01')),
        'low': low,
        'empty': empty,
        'offline': offline,
        'by_status': by_status,
        'products': Rack.objects.values('product_id').distinct().count() if racks is None else len({r.product_id for r in racks}),
    }


def record_pulse(depletion=0, restock=0):
    totals = store_totals()
    now = timezone.now()
    StockPulse.objects.create(
        timestamp=now,
        total_stock=totals['stock'],
        depletion=depletion,
        restock=restock,
        inventory_value=totals['value'],
    )
    extra = list(StockPulse.objects.order_by('-timestamp').values_list('id', flat=True)[180:])
    if extra:
        StockPulse.objects.filter(id__in=extra).delete()
    hour = now.replace(minute=0, second=0, microsecond=0)
    snap, created = HourlySnapshot.objects.get_or_create(
        timestamp=hour,
        defaults={
            'total_stock': totals['stock'],
            'depletion': depletion,
            'restock': restock,
            'inventory_value': totals['value'],
            'low_count': totals['low'],
            'empty_count': totals['empty'],
        },
    )
    if not created:
        snap.total_stock = totals['stock']
        snap.depletion = snap.depletion + depletion
        snap.restock = snap.restock + restock
        snap.inventory_value = totals['value']
        snap.low_count = totals['low']
        snap.empty_count = totals['empty']
        snap.save()
    return totals


def record_sensor_miss(rack):
    SensorReading.objects.create(
        rack=rack,
        measured_weight=rack.measured_weight,
        quantity=rack.quantity,
        successful=False,
        simulated=True,
        note='Sensor offline — no packet received',
    )
    state = get_state()
    state.failed_readings += 1
    state.save(update_fields=['failed_readings'])
    rack.signal = 0
    rack.last_updated = timezone.now()
    rack.save()
    rack.refresh_status()
    sync_alerts(rack)


def category_breakdown(racks):
    totals = {name: 0 for name, _ in Product.CATEGORIES}
    for rack in racks:
        totals[rack.product.category] = totals.get(rack.product.category, 0) + rack.quantity
    grand = sum(totals.values()) or 1
    return [
        {'name': name, 'quantity': qty, 'percent': round(qty / grand * 100)}
        for name, qty in totals.items()
    ]


def movement_rates(days=14):
    since = timezone.now() - timedelta(days=days)
    rows = (
        StockMovement.objects.filter(timestamp__gte=since, quantity_change__lt=0)
        .values('rack_id')
        .annotate(total=Sum('quantity_change'))
    )
    return {row['rack_id']: round((-row['total']) / days, 2) for row in rows}

"""Background demo clock.

One cycle runs every `poll_interval` seconds (default 60). Each cycle stands in
for a short sample of customer movement. It is accelerated demonstration data,
not an hourly dump from a load cell.

Replace `run_cycle` inputs with `ingest` from /api/sensors/ingest/ when a device is attached.
"""

import logging
import random
import threading
import time
from datetime import timedelta

from django.db import close_old_connections
from django.utils import timezone

from core.models import Rack
from core.services.gateway import MockSensorGateway
from core.services.inventory import commit_weight, cycle_interval, get_state, record_pulse, set_quantity

logger = logging.getLogger(__name__)
_lock = threading.Lock()
_started = False
_gateway = MockSensorGateway()

FAST_CATEGORIES = {'Dairy Products', 'Beverages', 'Snacks'}


def run_tick(force=False):
    if not _lock.acquire(blocking=False):
        state = get_state()
        if state.next_tick:
            return max(1, int((state.next_tick - timezone.now()).total_seconds()))
        return cycle_interval()
    try:
        return _run_tick(force)
    finally:
        _lock.release()


def _run_tick(force):
    state = get_state()
    interval = cycle_interval()
    now = timezone.now()
    if not force and state.paused:
        return 5
    if not force and state.next_tick and now < state.next_tick:
        return max(1, int((state.next_tick - now).total_seconds()))
    if not Rack.objects.exists():
        state.next_tick = now + timedelta(seconds=interval)
        state.save(update_fields=['next_tick'])
        return interval

    from core.models import StoreSetting
    store = StoreSetting.objects.first()
    touch_count = max(1, min(int(store.simulation_speed if store else 8), 20))

    online = list(Rack.objects.filter(sensor_online=True).select_related('product'))
    random.shuffle(online)
    depletion = 0
    restocked = 0
    touched = set()

    for rack in online[:touch_count]:
        if rack.quantity <= 0:
            continue
        step = 1 if random.random() < 0.8 else 0
        if rack.product.category in FAST_CATEGORIES and rack.quantity > 2 and random.random() < 0.4:
            step = 2
        if step <= 0:
            continue
        step = min(step, rack.quantity)
        result = commit_weight(
            rack,
            _gateway.reading_for(rack, rack.quantity - step),
            'Estimated depletion',
            simulated=True,
            battery=max(8, rack.battery - random.choice([0, 0, 0, 1])),
            signal=min(100, max(35, rack.signal + random.choice([-4, -2, 0, 1, 3]))),
            note='Simulated cycle',
        )
        touched.add(rack.id)
        if result.get('ok'):
            depletion += max(0, result['previous'] - result['quantity'])

    from core.models import SensorReading
    from core.services.inventory import get_state as load_state
    quiet = [rack for rack in online if rack.id not in touched]
    if quiet:
        SensorReading.objects.bulk_create([
            SensorReading(
                rack=rack,
                measured_weight=rack.measured_weight,
                quantity=rack.quantity,
                successful=True,
                simulated=True,
                note='Simulated heartbeat',
            )
            for rack in quiet
        ])
        Rack.objects.filter(id__in=[rack.id for rack in quiet]).update(last_updated=timezone.now())
        state = load_state()
        state.successful_readings += len(quiet)
        state.save(update_fields=['successful_readings'])

    if online and random.random() < 0.07:
        rack = random.choice(online)
        commit_weight(
            rack,
            _gateway.glitch(rack),
            'Estimated depletion',
            simulated=True,
            battery=rack.battery,
            signal=rack.signal,
            note='Rejected simulated packet',
        )

    lows = list(
        Rack.objects.filter(sensor_online=True).select_related('product')
    )
    lows = [rack for rack in lows if rack.quantity < rack.capacity and rack.stock_percent <= rack.min_percent]
    if lows and random.random() < 0.28:
        rack = random.choice(lows)
        add = min(random.randint(6, 12), rack.capacity - rack.quantity)
        if add > 0:
            before = rack.quantity
            result = set_quantity(rack, before + add, 'Restock', simulated=True)
            if result.get('ok'):
                restocked += max(0, result['quantity'] - before)

    from core.services.inventory import record_sensor_miss
    for rack in Rack.objects.filter(sensor_online=False).select_related('product'):
        record_sensor_miss(rack)

    record_pulse(depletion=depletion, restock=restocked)
    state.last_tick = timezone.now()
    state.next_tick = state.last_tick + timedelta(seconds=interval)
    state.tick_count += 1
    state.save(update_fields=['last_tick', 'next_tick', 'tick_count'])
    return interval


def _loop():
    time.sleep(2)
    while True:
        wait = 5
        try:
            close_old_connections()
            wait = run_tick(force=False)
        except Exception:
            logger.exception('SmartStock simulation cycle failed')
            wait = 5
        finally:
            close_old_connections()
        time.sleep(max(1, min(5, int(wait or 1))))


def start_simulator():
    global _started
    with _lock:
        if _started:
            return
        _started = True
    threading.Thread(target=_loop, name='smartstock-sim', daemon=True).start()

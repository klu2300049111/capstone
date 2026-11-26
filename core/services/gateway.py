"""Sensor gateway.

The demo uses MockSensorGateway. A rack controller (STM32 + HX711, or ESP8266)
can later POST weight packets to /api/sensors/ingest/. Keep that view as the only
hardware entry point so the dashboard, alerts, and stock math stay unchanged.
"""

import random
from decimal import Decimal

from core.services.inventory import weight_for_quantity


class MockSensorGateway:
    """Produces labelled simulated readings. It never claims to be live hardware."""

    source = 'simulated'

    def reading_for(self, rack, quantity):
        quantity = max(0, min(rack.capacity, int(quantity)))
        weight = weight_for_quantity(rack, quantity)
        # A tenth of a kilogram of shelf noise, still inside the validation window.
        noise = Decimal(str(random.choice([-0.04, -0.02, 0, 0, 0.02, 0.03])))
        return (weight + noise).quantize(Decimal('0.001'))

    def glitch(self, rack):
        return (rack.measured_weight * Decimal('2.4')).quantize(Decimal('0.001'))

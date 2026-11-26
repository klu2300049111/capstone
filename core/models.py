from decimal import Decimal, ROUND_HALF_UP

from django.db import models
from django.utils import timezone


class StoreSetting(models.Model):
    store_name = models.CharField(max_length=100, default='FreshMart Central')
    location = models.CharField(max_length=150, default='Indiranagar, Bengaluru')
    currency = models.CharField(max_length=10, default='INR')
    simulation_speed = models.IntegerField(default=8)
    poll_interval = models.IntegerField(default=60)
    low_threshold = models.IntegerField(default=30)
    critical_threshold = models.IntegerField(default=10)
    notify_alerts = models.BooleanField(default=True)
    notify_sensors = models.BooleanField(default=True)

    def __str__(self):
        return self.store_name


class SimulatorState(models.Model):
    last_tick = models.DateTimeField(null=True, blank=True)
    next_tick = models.DateTimeField(null=True, blank=True)
    tick_count = models.PositiveIntegerField(default=0)
    successful_readings = models.PositiveIntegerField(default=0)
    failed_readings = models.PositiveIntegerField(default=0)
    paused = models.BooleanField(default=False)

    def __str__(self):
        return f'Cycle {self.tick_count}'


class Supplier(models.Model):
    name = models.CharField(max_length=100)
    contact = models.CharField(max_length=100, blank=True)
    lead_days = models.IntegerField(default=2)

    def __str__(self):
        return self.name


class Product(models.Model):
    CATEGORIES = [
        ('Groceries', 'Groceries'),
        ('Beverages', 'Beverages'),
        ('Dairy Products', 'Dairy Products'),
        ('Snacks', 'Snacks'),
        ('Personal Care', 'Personal Care'),
        ('Household Products', 'Household Products'),
    ]
    product_id = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=100)
    category = models.CharField(max_length=30, choices=CATEGORIES)
    sku = models.CharField(max_length=30, unique=True)
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    unit_weight = models.DecimalField(max_digits=8, decimal_places=3)
    minimum_stock = models.IntegerField(default=10)
    supplier = models.ForeignKey(Supplier, on_delete=models.SET_NULL, null=True, blank=True)

    class Meta:
        ordering = ['name']

    def __str__(self):
        return self.name


class Rack(models.Model):
    STATUS_CHOICES = [
        ('Normal', 'Normal'),
        ('Low Stock', 'Low Stock'),
        ('Critical', 'Critical'),
        ('Empty', 'Empty'),
        ('Sensor Offline', 'Sensor Offline'),
    ]
    rack_id = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=100)
    section = models.CharField(max_length=60)
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name='racks')
    sensor_id = models.CharField(max_length=30, unique=True)
    sensor_type = models.CharField(max_length=40, default='HX711 load cell')
    capacity = models.IntegerField(default=50)
    empty_weight = models.DecimalField(max_digits=8, decimal_places=3)
    measured_weight = models.DecimalField(max_digits=8, decimal_places=3)
    min_percent = models.PositiveIntegerField(default=30)
    critical_percent = models.PositiveIntegerField(default=10)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='Normal')
    sensor_online = models.BooleanField(default=True)
    battery = models.IntegerField(default=100)
    signal = models.IntegerField(default=90)
    last_updated = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ['rack_id']

    @property
    def quantity(self):
        unit = self.product.unit_weight
        if not unit or unit <= 0:
            return 0
        raw = (self.measured_weight - self.empty_weight) / unit
        rounded = int(raw.quantize(Decimal('1'), rounding=ROUND_HALF_UP))
        return max(0, min(self.capacity, rounded))

    @property
    def stock_percent(self):
        if not self.capacity:
            return 0
        return round((self.quantity / self.capacity) * 100)

    @property
    def inventory_value(self):
        return Decimal(self.quantity) * self.product.unit_price

    def refresh_status(self, save=True):
        quantity = self.quantity
        percent = self.stock_percent
        if not self.sensor_online:
            self.status = 'Sensor Offline'
        elif quantity <= 0:
            self.status = 'Empty'
        elif percent <= self.critical_percent:
            self.status = 'Critical'
        elif percent <= self.min_percent:
            self.status = 'Low Stock'
        else:
            self.status = 'Normal'
        if save:
            self.save()
        return self.status

    def __str__(self):
        return f'{self.rack_id} · {self.name}'


class SensorReading(models.Model):
    rack = models.ForeignKey(Rack, on_delete=models.CASCADE, related_name='readings')
    measured_weight = models.DecimalField(max_digits=8, decimal_places=3)
    quantity = models.IntegerField()
    timestamp = models.DateTimeField(default=timezone.now, db_index=True)
    successful = models.BooleanField(default=True)
    simulated = models.BooleanField(default=True)
    note = models.CharField(max_length=160, blank=True)

    class Meta:
        ordering = ['-timestamp']


class StockMovement(models.Model):
    rack = models.ForeignKey(Rack, on_delete=models.CASCADE, related_name='movements')
    quantity_change = models.IntegerField()
    quantity_after = models.IntegerField()
    movement_type = models.CharField(max_length=40)
    timestamp = models.DateTimeField(default=timezone.now, db_index=True)
    simulated = models.BooleanField(default=True)

    class Meta:
        ordering = ['-timestamp']


class RestockRequest(models.Model):
    STATUSES = [
        ('Pending', 'Pending'),
        ('Ordered', 'Ordered'),
        ('Shipped', 'Shipped'),
        ('Received', 'Received'),
    ]
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    rack = models.ForeignKey(Rack, on_delete=models.CASCADE, related_name='restocks')
    quantity = models.IntegerField()
    status = models.CharField(max_length=20, choices=STATUSES, default='Pending')
    supplier = models.ForeignKey(Supplier, on_delete=models.SET_NULL, null=True)
    estimated_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']


class Alert(models.Model):
    SEVERITIES = [('Critical', 'Critical'), ('Warning', 'Warning'), ('Info', 'Info')]
    STATUSES = [('Open', 'Open'), ('Acknowledged', 'Acknowledged'), ('Resolved', 'Resolved')]
    rack = models.ForeignKey(Rack, on_delete=models.CASCADE, related_name='alerts')
    alert_type = models.CharField(max_length=40)
    severity = models.CharField(max_length=20, choices=SEVERITIES)
    description = models.CharField(max_length=250)
    status = models.CharField(max_length=20, choices=STATUSES, default='Open')
    created_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        ordering = ['-created_at']


class HourlySnapshot(models.Model):
    timestamp = models.DateTimeField(unique=True)
    total_stock = models.IntegerField()
    depletion = models.IntegerField(default=0)
    restock = models.IntegerField(default=0)
    inventory_value = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    low_count = models.IntegerField(default=0)
    empty_count = models.IntegerField(default=0)

    class Meta:
        ordering = ['timestamp']


class StockPulse(models.Model):
    """One point per live demo cycle. Historical charts use HourlySnapshot."""

    timestamp = models.DateTimeField(db_index=True)
    total_stock = models.IntegerField()
    depletion = models.IntegerField(default=0)
    restock = models.IntegerField(default=0)
    inventory_value = models.DecimalField(max_digits=14, decimal_places=2, default=0)

    class Meta:
        ordering = ['timestamp']

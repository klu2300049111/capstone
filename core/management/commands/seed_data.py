import random
from collections import defaultdict
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.utils import timezone

from core.models import (
    Alert,
    HourlySnapshot,
    Product,
    Rack,
    RestockRequest,
    SensorReading,
    SimulatorState,
    StockMovement,
    StockPulse,
    StoreSetting,
    Supplier,
)
from core.services.inventory import sync_alerts

P_SELL = {
    'Dairy Products': 0.55,
    'Beverages': 0.50,
    'Snacks': 0.48,
    'Groceries': 0.34,
    'Personal Care': 0.20,
    'Household Products': 0.24,
}
STEP = {
    'Dairy Products': 2,
    'Beverages': 2,
    'Snacks': 2,
    'Groceries': 1,
    'Personal Care': 1,
    'Household Products': 1,
}


def backward_step(rack, qty, hour):
    if hour < 9 or hour > 21:
        return qty, 0, 0
    fullness = qty / rack.capacity if rack.capacity else 0
    if fullness > 0.72 and random.random() < 0.16:
        amount = random.randint(6, 14)
        return max(0, qty - amount), 0, amount
    if qty < rack.capacity and random.random() < P_SELL[rack.product.category]:
        sold = random.randint(1, STEP[rack.product.category])
        return min(rack.capacity, qty + sold), sold, 0
    return qty, 0, 0


class Command(BaseCommand):
    help = 'Replace demo data with a consistent FreshMart dataset and 90 days of history.'

    def handle(self, *args, **options):
        random.seed(22)
        self.stdout.write('Clearing previous demo data...')
        StockPulse.objects.all().delete()
        HourlySnapshot.objects.all().delete()
        Alert.objects.all().delete()
        RestockRequest.objects.all().delete()
        StockMovement.objects.all().delete()
        SensorReading.objects.all().delete()
        Rack.objects.all().delete()
        Product.objects.all().delete()
        Supplier.objects.all().delete()
        StoreSetting.objects.all().delete()
        SimulatorState.objects.all().delete()

        store = StoreSetting.objects.create(
            store_name='FreshMart Central',
            location='100 Feet Road, Indiranagar, Bengaluru',
            currency='INR',
            simulation_speed=8,
            poll_interval=60,
            low_threshold=30,
            critical_threshold=10,
        )
        suppliers = [
            Supplier.objects.create(name='Bharat Foods Co.', contact='+91 80 4122 6100', lead_days=2),
            Supplier.objects.create(name='Southern Dairy Supply', contact='+91 80 4144 9001', lead_days=1),
            Supplier.objects.create(name='Metro Consumer Goods', contact='+91 80 4555 2233', lead_days=2),
            Supplier.objects.create(name='Deccan Home & Care', contact='+91 80 2661 7788', lead_days=3),
        ]
        catalog = [
            ('PRD-001', 'India Gate Basmati Rice', 'Groceries', 'RIC-5KG', '420', '5.000', 12, 0),
            ('PRD-002', 'Aashirvaad Whole Wheat Atta', 'Groceries', 'ATT-5KG', '285', '5.000', 10, 0),
            ('PRD-003', "Parry's Refined Sugar", 'Groceries', 'SUG-1KG', '58', '1.000', 20, 0),
            ('PRD-004', 'Fortune Sunflower Oil', 'Groceries', 'OIL-1L', '155', '0.910', 12, 0),
            ('PRD-005', 'Tata Salt', 'Groceries', 'TAT-1KG', '28', '1.000', 24, 0),
            ('PRD-006', 'Toor Dal Premium', 'Groceries', 'DAL-1KG', '164', '1.000', 16, 0),
            ('PRD-007', 'MDH Garam Masala', 'Groceries', 'MAS-100G', '86', '0.100', 12, 0),
            ('PRD-008', 'Maggi Masala Noodles', 'Groceries', 'MAG-280G', '56', '0.280', 24, 0),
            ('PRD-009', 'Coca-Cola Original', 'Beverages', 'COL-750', '40', '0.750', 24, 2),
            ('PRD-010', 'Bisleri Mineral Water', 'Beverages', 'WAT-1L', '20', '1.000', 30, 2),
            ('PRD-011', 'Tropicana Orange Juice', 'Beverages', 'JUC-1L', '115', '1.000', 12, 2),
            ('PRD-012', 'Red Bull Energy Drink', 'Beverages', 'RED-250', '125', '0.250', 10, 2),
            ('PRD-013', 'Tata Tea Gold', 'Beverages', 'TEA-500', '285', '0.500', 10, 2),
            ('PRD-014', 'Bru Instant Coffee', 'Beverages', 'COF-100', '195', '0.100', 8, 2),
            ('PRD-015', 'Amul Gold Milk', 'Dairy Products', 'MLK-1L', '68', '1.040', 24, 1),
            ('PRD-016', 'Amul Salted Butter', 'Dairy Products', 'BUT-500', '285', '0.500', 10, 1),
            ('PRD-017', 'Amul Cheese Slices', 'Dairy Products', 'CHS-200', '145', '0.200', 8, 1),
            ('PRD-018', 'Nandini Curd', 'Dairy Products', 'CUR-500', '35', '0.500', 16, 1),
            ('PRD-019', 'Amul Malai Paneer', 'Dairy Products', 'PAN-200', '95', '0.200', 8, 1),
            ('PRD-020', 'Mother Dairy Ghee', 'Dairy Products', 'GHE-500', '345', '0.455', 6, 1),
            ('PRD-021', 'Britannia Good Day', 'Snacks', 'BIS-600', '90', '0.600', 16, 2),
            ('PRD-022', "Lay's Classic Salted", 'Snacks', 'CHP-52', '20', '0.052', 30, 2),
            ('PRD-023', 'Parle-G Gold', 'Snacks', 'PRL-800', '55', '0.800', 20, 2),
            ('PRD-024', 'Haldiram Aloo Bhujia', 'Snacks', 'ALU-200', '60', '0.200', 14, 2),
            ('PRD-025', 'Cadbury Dairy Milk Silk', 'Snacks', 'SLK-150', '180', '0.150', 10, 2),
            ('PRD-026', 'Kurkure Masala Munch', 'Snacks', 'KRK-90', '20', '0.090', 24, 2),
            ('PRD-027', 'Dove Beauty Bar', 'Personal Care', 'SOAP-125', '75', '0.125', 12, 2),
            ('PRD-028', 'Colgate Strong Teeth', 'Personal Care', 'TOO-200', '110', '0.200', 14, 2),
            ('PRD-029', 'Sunsilk Smooth Shampoo', 'Personal Care', 'SHA-340', '210', '0.340', 8, 2),
            ('PRD-030', 'Dettol Antiseptic', 'Personal Care', 'DET-500', '165', '0.550', 8, 3),
            ('PRD-031', 'Nivea Soft Cream', 'Personal Care', 'NIV-200', '199', '0.200', 8, 3),
            ('PRD-032', 'Surf Excel Easy Wash', 'Household Products', 'DETG-1K', '175', '1.000', 10, 3),
            ('PRD-033', 'Vim Dishwash Bar', 'Household Products', 'VIM-300', '32', '0.300', 16, 3),
            ('PRD-034', 'Harpic Bathroom Cleaner', 'Household Products', 'HAR-500', '99', '0.550', 8, 3),
            ('PRD-035', 'Good Knight Refill', 'Household Products', 'GK-45', '85', '0.045', 10, 3),
            ('PRD-036', 'Scotch-Brite Scrub Pad', 'Household Products', 'SCT-3', '55', '0.090', 12, 3),
        ]
        products = {}
        for pid, name, category, sku, price, weight, minimum, supplier_index in catalog:
            products[pid] = Product.objects.create(
                product_id=pid,
                name=name,
                category=category,
                sku=sku,
                unit_price=Decimal(price),
                unit_weight=Decimal(weight),
                minimum_stock=minimum,
                supplier=suppliers[supplier_index],
            )

        plan = [
            ('PRD-001', 'Aisle A · Staples', 'A1', 40, 32, '12.000', True),
            ('PRD-002', 'Aisle A · Staples', 'A1', 36, 29, '12.000', True),
            ('PRD-003', 'Aisle A · Staples', 'A2', 80, 58, '8.000', True),
            ('PRD-004', 'Aisle A · Staples', 'A2', 48, 20, '10.000', True),
            ('PRD-005', 'Aisle A · Staples', 'A2', 90, 64, '8.000', True),
            ('PRD-006', 'Aisle A · Staples', 'A3', 50, 14, '8.000', True),
            ('PRD-008', 'Aisle A · Staples', 'A3', 120, 10, '6.000', True),
            ('PRD-009', 'Aisle C · Beverages', 'C1', 110, 78, '7.000', True),
            ('PRD-010', 'Aisle C · Beverages', 'C1', 150, 112, '7.000', True),
            ('PRD-011', 'Aisle C · Beverages', 'C2', 60, 36, '7.000', True),
            ('PRD-012', 'Aisle C · Beverages', 'C2', 40, 11, '6.000', True),
            ('PRD-013', 'Aisle C · Beverages', 'C3', 36, 24, '6.000', True),
            ('PRD-014', 'Aisle C · Beverages', 'C3', 30, 7, '6.000', True),
            ('PRD-015', 'Aisle B · Dairy', 'B1', 90, 52, '8.000', True),
            ('PRD-015', 'Aisle B · Dairy', 'B2', 90, 7, '8.000', True),
            ('PRD-016', 'Aisle B · Dairy', 'B1', 40, 26, '8.000', True),
            ('PRD-017', 'Aisle B · Dairy', 'B2', 36, 8, '7.000', True),
            ('PRD-018', 'Aisle B · Dairy', 'B3', 80, 6, '7.000', True),
            ('PRD-019', 'Aisle B · Dairy', 'B3', 36, 0, '7.000', True),
            ('PRD-020', 'Aisle B · Dairy', 'B4', 24, 16, '8.000', True),
            ('PRD-021', 'Aisle D · Snacks', 'D1', 100, 62, '6.000', True),
            ('PRD-022', 'Aisle D · Snacks', 'D1', 180, 140, '6.000', True),
            ('PRD-023', 'Aisle D · Snacks', 'D2', 120, 22, '6.000', True),
            ('PRD-024', 'Aisle D · Snacks', 'D2', 70, 48, '6.000', True),
            ('PRD-027', 'Aisle E · Personal Care', 'E1', 80, 44, '6.000', True),
            ('PRD-028', 'Aisle E · Personal Care', 'E1', 70, 6, '6.000', True),
            ('PRD-029', 'Aisle E · Personal Care', 'E2', 40, 18, '6.000', False),
            ('PRD-032', 'Aisle F · Household', 'F1', 50, 0, '8.000', True),
        ]
        racks = []
        for index, (pid, section, code, capacity, qty, empty, online) in enumerate(plan, start=1):
            product = products[pid]
            empty_weight = Decimal(empty)
            measured = (empty_weight + product.unit_weight * Decimal(qty)).quantize(Decimal('0.001'))
            rack = Rack(
                rack_id=f'RACK-{index:03d}',
                name=f'{product.name} · {code}',
                section=section,
                product=product,
                sensor_id=f'SNS-{index:03d}',
                sensor_type='HX711 load cell',
                capacity=capacity,
                empty_weight=empty_weight,
                measured_weight=measured,
                min_percent=store.low_threshold,
                critical_percent=store.critical_threshold,
                sensor_online=online,
                battery=22 if not online else random.randint(68, 98),
                signal=0 if not online else random.randint(74, 99),
                last_updated=timezone.now(),
            )
            rack.refresh_status(save=False)
            racks.append(rack)
        Rack.objects.bulk_create(racks)
        racks = list(Rack.objects.select_related('product'))

        self.stdout.write('Building 90 days of hourly store history and 30 days of rack readings...')
        now = timezone.now().replace(minute=0, second=0, microsecond=0)
        total_hours = 24 * 90
        reading_hours = 24 * 30
        qty = {rack.id: rack.quantity for rack in racks}
        snapshots = []
        readings = []
        daily_sold = defaultdict(int)
        daily_restock = defaultdict(int)
        eod_qty = {}

        for hour_index in range(total_hours):
            stamp = now - timedelta(hours=hour_index)
            local = timezone.localtime(stamp)
            stock = sum(qty.values())
            value = sum((Decimal(qty[rack.id]) * rack.product.unit_price for rack in racks), Decimal('0'))
            low_count = 0
            empty_count = 0
            for rack in racks:
                current = qty[rack.id]
                if not rack.sensor_online and hour_index < 12:
                    continue
                percent = round(current / rack.capacity * 100) if rack.capacity else 0
                if current <= 0:
                    empty_count += 1
                elif percent <= rack.critical_percent or percent <= rack.min_percent:
                    low_count += 1
            snapshots.append(HourlySnapshot(
                timestamp=stamp,
                total_stock=stock,
                depletion=0,
                restock=0,
                inventory_value=value.quantize(Decimal('0.01')),
                low_count=low_count,
                empty_count=empty_count,
            ))
            if hour_index < reading_hours:
                for rack in racks:
                    weight = (rack.empty_weight + rack.product.unit_weight * Decimal(qty[rack.id])).quantize(Decimal('0.001'))
                    failed = (not rack.sensor_online) and hour_index < 12
                    readings.append(SensorReading(
                        rack=rack,
                        measured_weight=weight,
                        quantity=qty[rack.id],
                        timestamp=stamp,
                        successful=not failed,
                        simulated=True,
                        note='Reconstructed demo history' if not failed else 'Sensor offline in demo history',
                    ))
            if local.hour == 20:
                for rack in racks:
                    eod_qty[(rack.id, local.date())] = qty[rack.id]
            sold_hour = 0
            restock_hour = 0
            for rack in racks:
                new_qty, sold, restocked = backward_step(rack, qty[rack.id], local.hour)
                qty[rack.id] = new_qty
                sold_hour += sold
                restock_hour += restocked
                daily_sold[(rack.id, local.date())] += sold
                daily_restock[(rack.id, local.date())] += restocked
            snapshots[-1].depletion = sold_hour
            snapshots[-1].restock = restock_hour

        self.stdout.write(f'Writing {len(snapshots)} hourly snapshots and {len(readings)} sensor readings...')
        HourlySnapshot.objects.bulk_create(snapshots, batch_size=500)
        for start in range(0, len(readings), 1000):
            SensorReading.objects.bulk_create(readings[start:start + 1000], batch_size=1000)

        movements = []
        now_real = timezone.now()
        for (rack_id, day), sold in daily_sold.items():
            if sold <= 0:
                continue
            recorded = max(1, sold // 5) if sold >= 6 and random.random() < 0.12 else 0
            estimated = sold - recorded
            after = eod_qty.get((rack_id, day), 0)
            stamp = timezone.make_aware(datetime.combine(day, time(20, 0)), timezone.get_current_timezone())
            if stamp > now_real:
                stamp = now_real - timedelta(minutes=20)
            if estimated:
                movements.append(StockMovement(
                    rack_id=rack_id,
                    quantity_change=-estimated,
                    quantity_after=after,
                    movement_type='Estimated depletion',
                    timestamp=stamp,
                    simulated=True,
                ))
            if recorded:
                movements.append(StockMovement(
                    rack_id=rack_id,
                    quantity_change=-recorded,
                    quantity_after=max(0, after),
                    movement_type='Recorded sale',
                    timestamp=stamp - timedelta(hours=3),
                    simulated=True,
                ))
        for (rack_id, day), amount in daily_restock.items():
            if amount <= 0:
                continue
            stamp = timezone.make_aware(datetime.combine(day, time(11, 0)), timezone.get_current_timezone())
            if stamp > now_real:
                stamp = now_real - timedelta(hours=2)
            movements.append(StockMovement(
                rack_id=rack_id,
                quantity_change=amount,
                quantity_after=eod_qty.get((rack_id, day), amount),
                movement_type='Restock',
                timestamp=stamp,
                simulated=True,
            ))
        StockMovement.objects.bulk_create(movements, batch_size=800)

        recent = list(HourlySnapshot.objects.order_by('-timestamp')[:12])
        recent.reverse()
        StockPulse.objects.bulk_create([
            StockPulse(
                timestamp=now_real - timedelta(minutes=(len(recent) - index) * 5),
                total_stock=snap.total_stock,
                depletion=max(0, snap.depletion // 8),
                restock=max(0, snap.restock // 8),
                inventory_value=snap.inventory_value,
            )
            for index, snap in enumerate(recent, start=1)
        ])

        for rack in racks:
            sync_alerts(rack)
        Alert.objects.create(
            rack=racks[0],
            alert_type='Abnormal Weight Change',
            severity='Info',
            description='A noisy packet on the rice rack was rejected last week. Stock was left unchanged.',
            status='Resolved',
            created_at=now_real - timedelta(days=6),
        )

        for rack in racks:
            if rack.status not in ('Low Stock', 'Critical', 'Empty'):
                continue
            order_qty = max(rack.product.minimum_stock, int(rack.capacity * 0.75) - rack.quantity)
            order_qty = max(1, order_qty)
            RestockRequest.objects.create(
                product=rack.product,
                rack=rack,
                quantity=order_qty,
                status='Ordered' if rack.status == 'Low Stock' else 'Pending',
                supplier=rack.product.supplier,
                estimated_cost=(rack.product.unit_price * order_qty).quantize(Decimal('0.01')),
                created_at=now_real - timedelta(hours=rack.id % 18 + 1),
            )
        for rack in [item for item in racks if item.status == 'Normal'][:4]:
            qty = 12
            RestockRequest.objects.create(
                product=rack.product,
                rack=rack,
                quantity=qty,
                status='Received',
                supplier=rack.product.supplier,
                estimated_cost=(rack.product.unit_price * qty).quantize(Decimal('0.01')),
                created_at=now_real - timedelta(days=9),
            )

        successful = SensorReading.objects.filter(successful=True).count()
        failed = SensorReading.objects.filter(successful=False).count()
        SimulatorState.objects.create(
            last_tick=now_real,
            next_tick=now_real + timedelta(seconds=store.poll_interval),
            tick_count=0,
            successful_readings=successful,
            failed_readings=failed,
            paused=False,
        )
        stock = sum(rack.quantity for rack in racks)
        value = sum((Decimal(rack.quantity) * rack.product.unit_price for rack in racks), Decimal('0'))
        self.stdout.write(self.style.SUCCESS(
            f'Seeded {len(products)} products, {len(racks)} racks, {stock} units, value ₹{value.quantize(Decimal("1"))}.'
        ))

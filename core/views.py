from django.contrib import messages
from django.db.models import Count
from django.http import HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from datetime import timedelta
from decimal import Decimal
import csv
import random

from .models import Alert, Rack, Product, RestockRequest, SensorReading, StockMovement, StockPulse, StoreSetting
from .services.analytics import build_analytics, chart_for
from .services.inventory import category_breakdown, cycle_interval, store_totals

MODULES = [
    ('Overview', [('Dashboard', 'dashboard'), ('Live Monitoring', 'monitoring'), ('Rack Management', 'racks'), ('Inventory', 'inventory')]),
    ('Analytics', [('Stock Analytics', 'analytics'), ('Sales Analytics', 'sales'), ('Demand Forecasting', 'forecasting')]),
    ('Operations', [('Alerts & Notifications', 'alerts'), ('Restock Management', 'restocking'), ('Sensor Management', 'sensors')]),
    ('System', [('Reports', 'reports'), ('Settings', 'settings')]),
]

def inventory_context():
    racks = Rack.objects.select_related('product').all()
    products = Product.objects.all()
    available = sum(r.quantity for r in racks)
    inventory_value = sum(Decimal(r.quantity) * r.product.unit_price for r in racks)
    return {
        'modules': MODULES, 'store': StoreSetting.objects.first(), 'racks': racks,
        'products': products, 'open_alerts': Alert.objects.filter(status='Open').count(),
        'available_stock': available, 'inventory_value': inventory_value,
        'rack_count': racks.count(), 'product_count': products.count(),
        'low_stock_count': racks.filter(status__in=['Low Stock', 'Critical', 'Empty']).count(),
        'empty_count': racks.filter(status='Empty').count(),
    }

def dashboard(request):
    context = inventory_context()
    status_summary = {status: 0 for status, _ in Rack.STATUS_CHOICES}
    status_summary.update({
        item['status']: item['count']
        for item in Rack.objects.values('status').annotate(count=Count('id'))
    })
    rack_total = context['rack_count']
    context.update({
        'category_stock': category_breakdown(context['racks']),
        'health_rows': [
            {
                'name': status,
                'count': count,
                'percent': round(count / rack_total * 100) if rack_total else 0,
            }
            for status, count in status_summary.items()
        ],
        'healthy_percent': round(status_summary['Normal'] / rack_total * 100) if rack_total else 0,
        'status_summary': status_summary,
        'recent_readings': SensorReading.objects.select_related('rack').order_by('-timestamp')[:8],
        'recent_movements': StockMovement.objects.select_related('rack').order_by('-timestamp')[:8],
        'critical_alerts': Alert.objects.select_related('rack').filter(status='Open').order_by('-created_at')[:5],
    })
    return render(request, 'core/dashboard.html', context)


def dashboard_market_data(request):
    range_key = request.GET.get('range', '1h')
    point_limits = {'1h': 60, '3h': 180, '24h': 24}
    if range_key not in point_limits:
        return JsonResponse({'error': 'Unsupported chart range.'}, status=400)

    chart = chart_for(range_key)
    limit = point_limits[range_key] - 1
    for key in ('labels', 'stock', 'depletion', 'restock', 'value'):
        chart[key] = chart[key][-limit:] if limit else []

    totals = store_totals()
    now = timezone.now()
    chart['labels'].append(timezone.localtime(now).strftime('%H:%M'))
    chart['stock'].append(totals['stock'])
    chart['depletion'].append(0)
    chart['restock'].append(0)
    chart['value'].append(float(totals['value']))
    chart['current'] = {
        'stock': totals['stock'],
        'value': float(totals['value']),
        'low': totals['low'] + totals['empty'],
        'empty': totals['empty'],
        'products': Product.objects.count(),
        'racks': len(totals['racks']),
        'by_status': totals['by_status'],
        'categories': category_breakdown(totals['racks']),
    }
    chart['updated_at'] = now.isoformat()
    return JsonResponse(chart)


def monitoring(request):
    context = inventory_context()
    racks = context['racks']
    if request.GET.get('status'): racks = racks.filter(status=request.GET['status'])
    if request.GET.get('category'): racks = racks.filter(product__category=request.GET['category'])
    if request.GET.get('q'): racks = racks.filter(name__icontains=request.GET['q'])
    context.update({'filtered_racks': racks, 'statuses': Rack.STATUS_CHOICES, 'categories': Product.CATEGORIES})
    return render(request, 'core/monitoring.html', context)

def racks(request):
    context = inventory_context()
    if request.method == 'POST':
        rack = Rack(rack_id=request.POST['rack_id'], name=request.POST['name'], section=request.POST['section'],
            product_id=request.POST['product'], sensor_id=request.POST['sensor_id'],
            capacity=int(request.POST['capacity']), empty_weight=Decimal(request.POST['empty_weight']),
            measured_weight=Decimal(request.POST['measured_weight']))
        rack.save(); rack.refresh_status()
        messages.success(request, 'Rack added successfully.')
        return redirect('racks')
    context['status_summary'] = {s[0]: Rack.objects.filter(status=s[0]).count() for s in Rack.STATUS_CHOICES}
    return render(request, 'core/racks.html', context)

def inventory(request):
    context = inventory_context()
    products = context['products']
    if request.GET.get('category'): products = products.filter(category=request.GET['category'])
    if request.GET.get('q'): products = products.filter(name__icontains=request.GET['q'])
    context.update({'filtered_products': products, 'categories': Product.CATEGORIES})
    return render(request, 'core/inventory.html', context)

def analytics(request):
    context = inventory_context()
    analytics_data = build_analytics()
    context.update(analytics_data)
    context['analytics_series'] = {
        'hourly': analytics_data['hourly'],
        'daily': analytics_data['daily'],
        'weekly': analytics_data['weekly'],
        'monthly': analytics_data['monthly'],
        'valuation': analytics_data['valuation'],
    }
    context['week_depletion'] = sum(analytics_data['weekly']['depletion'])
    context['week_restock'] = sum(analytics_data['weekly']['restock'])
    context['max_week_units'] = max((item['week'] for item in analytics_data['products']), default=1) or 1
    return render(request, 'core/analytics.html', context)


def analytics_live_data(request):
    now = timezone.now()
    totals = store_totals()
    pulse = StockPulse.objects.order_by('-timestamp').first()
    is_recent = pulse and pulse.timestamp >= now - timedelta(seconds=cycle_interval() * 2)
    return JsonResponse({
        'stock': totals['stock'],
        'value': float(totals['value']),
        'depletion': pulse.depletion if is_recent else 0,
        'restock': pulse.restock if is_recent else 0,
        'pulse_timestamp': pulse.timestamp.isoformat() if is_recent else None,
        'label': timezone.localtime(now).strftime('%d %b %H:%M'),
        'categories': category_breakdown(totals['racks']),
        'updated_at': now.isoformat(),
    })

def sales(request):
    context = inventory_context()
    context['top_moving'] = sorted(context['racks'], key=lambda rack: rack.quantity, reverse=True)[:8]
    return render(request, 'core/sales.html', context)

def forecasting(request):
    context = inventory_context()
    forecasts = []
    for rack in sorted(context['racks'], key=lambda rack: rack.quantity, reverse=True)[:8]:
        avg = max(1, round(rack.quantity / 12))
        days = max(0, round(rack.quantity / avg))
        forecasts.append({'rack': rack, 'avg_daily': avg, 'days': days,
                          'restock': max(0, rack.capacity-rack.quantity), 'confidence': 82+(rack.quantity % 12)})
    context['forecasts'] = forecasts
    return render(request, 'core/forecasting.html', context)

def alerts(request):
    context = inventory_context()
    context['alerts'] = Alert.objects.select_related('rack', 'rack__product').order_by('-created_at')
    return render(request, 'core/alerts.html', context)

def restocking(request):
    context = inventory_context()
    context['restocks'] = RestockRequest.objects.select_related('product', 'rack', 'supplier').order_by('-created_at')
    context['needs_restock'] = context['racks'].filter(status__in=['Low Stock', 'Critical', 'Empty'])
    return render(request, 'core/restocking.html', context)

def sensors(request):
    context = inventory_context()
    context['successful'] = SensorReading.objects.filter(successful=True).count()
    context['failed'] = SensorReading.objects.filter(successful=False).count()
    return render(request, 'core/sensors.html', context)

def reports(request):
    context = inventory_context()
    context['report_types'] = ['Inventory Summary', 'Stock Movement', 'Rack Performance', 'Low Stock', 'Sensor Health', 'Restocking']
    return render(request, 'core/reports.html', context)

def settings_view(request):
    store = StoreSetting.objects.first()
    if request.method == 'POST':
        store.store_name=request.POST['store_name']; store.location=request.POST['location']
        store.currency=request.POST['currency']; store.simulation_speed=int(request.POST['simulation_speed'])
        store.poll_interval=int(request.POST['poll_interval']); store.low_threshold=int(request.POST['low_threshold'])
        store.critical_threshold=int(request.POST['critical_threshold']); store.save()
        messages.success(request, 'Store settings saved.')
        return redirect('settings')
    return render(request, 'core/settings.html', inventory_context())

def generate_reading(request, rack_id):
    rack = get_object_or_404(Rack, id=rack_id)
    if not rack.sensor_online: return JsonResponse({'ok': False, 'message': 'Sensor is offline'})
    previous = rack.quantity
    change = random.choice([-2, -1, -1, 0, 1])
    target = max(0, min(rack.capacity, rack.quantity + change))
    rack.measured_weight = rack.empty_weight + (rack.product.unit_weight * target)
    rack.last_updated = timezone.now(); rack.save(); rack.refresh_status()
    SensorReading.objects.create(rack=rack, measured_weight=rack.measured_weight, quantity=target)
    if previous != target:
        StockMovement.objects.create(rack=rack, quantity_change=target-previous, quantity_after=target,
                                      movement_type='Stock Depletion' if target < previous else 'Stock Adjustment')
    return JsonResponse({'ok': True, 'quantity': target, 'status': rack.status})

def generate_all_readings(request):
    racks = Rack.objects.filter(sensor_online=True)
    for rack in racks:
        generate_reading(request, rack.id)
    return JsonResponse({'ok': True, 'count': racks.count()})

def toggle_sensor(request, rack_id):
    rack = get_object_or_404(Rack, id=rack_id)
    rack.sensor_online = not rack.sensor_online; rack.last_updated = timezone.now()
    rack.save(); rack.refresh_status()
    return redirect(request.META.get('HTTP_REFERER', 'monitoring'))

def restock_rack(request, rack_id):
    rack = get_object_or_404(Rack, id=rack_id)
    previous=rack.quantity
    rack.measured_weight=rack.empty_weight+(rack.product.unit_weight*rack.capacity)
    rack.save(); rack.refresh_status()
    StockMovement.objects.create(rack=rack, quantity_change=rack.quantity-previous,
                                  quantity_after=rack.quantity, movement_type='Restock')
    messages.success(request, f'{rack.name} restocked to {rack.quantity} units.')
    return redirect(request.META.get('HTTP_REFERER', 'restocking'))

def update_alert(request, alert_id, action):
    alert=get_object_or_404(Alert,id=alert_id)
    alert.status='Acknowledged' if action=='acknowledge' else 'Resolved'; alert.save()
    return redirect('alerts')

def export_csv(request, report):
    response=HttpResponse(content_type='text/csv')
    response['Content-Disposition']=f'attachment; filename="{report.lower().replace(" ", "-")}.csv"'
    writer=csv.writer(response)
    writer.writerow(['Rack ID','Product','Category','Quantity','Status','Sensor'])
    for rack in Rack.objects.select_related('product'):
        writer.writerow([rack.rack_id,rack.product.name,rack.product.category,rack.quantity,rack.status,rack.sensor_id])
    return response

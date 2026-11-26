from django.urls import path
from . import views

urlpatterns = [
    path('', views.dashboard, name='dashboard'),
    path('api/dashboard/market/', views.dashboard_market_data, name='dashboard_market_data'),
    path('monitoring/', views.monitoring, name='monitoring'),
    path('racks/', views.racks, name='racks'),
    path('inventory/', views.inventory, name='inventory'),
    path('analytics/', views.analytics, name='analytics'),
    path('api/analytics/live/', views.analytics_live_data, name='analytics_live_data'),
    path('sales/', views.sales, name='sales'),
    path('forecasting/', views.forecasting, name='forecasting'),
    path('alerts/', views.alerts, name='alerts'),
    path('restocking/', views.restocking, name='restocking'),
    path('sensors/', views.sensors, name='sensors'),
    path('reports/', views.reports, name='reports'),
    path('reports/csv/<str:report>/', views.export_csv, name='export_csv'),
    path('settings/', views.settings_view, name='settings'),
    path('action/reading/<int:rack_id>/', views.generate_reading, name='generate_reading'),
    path('action/reading-all/', views.generate_all_readings, name='generate_all_readings'),
    path('action/toggle-sensor/<int:rack_id>/', views.toggle_sensor, name='toggle_sensor'),
    path('action/restock/<int:rack_id>/', views.restock_rack, name='restock_rack'),
    path('action/alert/<int:alert_id>/<str:action>/', views.update_alert, name='update_alert'),
]

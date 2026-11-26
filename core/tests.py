from datetime import timedelta

from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from core.models import HourlySnapshot, StockPulse


class DashboardMarketDataTests(TestCase):
    def test_market_range_returns_recent_points_and_current_totals(self):
        now = timezone.now()
        StockPulse.objects.bulk_create([
            StockPulse(
                timestamp=now - timedelta(minutes=60 - index),
                total_stock=100 + index,
                inventory_value=1000 + index,
            )
            for index in range(61)
        ])

        response = self.client.get(reverse('dashboard_market_data'), {'range': '1h'})

        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(len(data['stock']), 60)
        self.assertEqual(data['stock'][-1], data['current']['stock'])
        self.assertEqual(data['value'][-1], data['current']['value'])

    def test_market_range_rejects_unsupported_range(self):
        response = self.client.get(reverse('dashboard_market_data'), {'range': 'all'})

        self.assertEqual(response.status_code, 400)
        self.assertIn('error', response.json())


class AnalyticsPageTests(TestCase):
    def test_sparse_analytics_history_is_completed_with_mock_points(self):
        now = timezone.now()
        HourlySnapshot.objects.create(
            timestamp=now - timedelta(days=2),
            total_stock=321,
            depletion=14,
            restock=6,
            inventory_value=5432,
        )
        StockPulse.objects.create(
            timestamp=now - timedelta(minutes=1),
            total_stock=330,
            depletion=3,
            restock=1,
            inventory_value=5500,
        )

        response = self.client.get(reverse('analytics'))

        self.assertEqual(response.status_code, 200)
        hourly = response.context['analytics_series']['hourly']
        daily = response.context['analytics_series']['daily']
        self.assertEqual(len(hourly['stock']), 60)
        self.assertIn(330, hourly['stock'])
        self.assertGreater(hourly['mocked_points'], 0)
        self.assertEqual(len(daily['stock']), 30)
        self.assertIn(321, daily['stock'])
        self.assertEqual(len(response.context['analytics_series']['weekly']['stock']), 12)
        self.assertEqual(len(response.context['analytics_series']['monthly']['stock']), 12)
        self.assertEqual(len(response.context['analytics_series']['valuation']['value']), 90)

    def test_live_analytics_endpoint_returns_simulator_data(self):
        StockPulse.objects.create(
            timestamp=timezone.now(),
            total_stock=250,
            depletion=4,
            restock=2,
            inventory_value=12500,
        )

        response = self.client.get(reverse('analytics_live_data'))

        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data['depletion'], 4)
        self.assertEqual(data['restock'], 2)
        self.assertIn('label', data)

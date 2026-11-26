from decimal import Decimal, ROUND_HALF_UP

from django import template
from django.utils import timezone
from django.utils.timesince import timesince

register = template.Library()


@register.filter
def inr(value):
    try:
        number = int(Decimal(value).quantize(Decimal('1'), rounding=ROUND_HALF_UP))
    except Exception:
        return value
    sign = '-' if number < 0 else ''
    digits = str(abs(number))
    if len(digits) <= 3:
        return sign + digits
    head, tail = digits[:-3], digits[-3:]
    groups = []
    while head:
        groups.append(head[-2:])
        head = head[:-2]
    return sign + ','.join(reversed(groups)) + ',' + tail


@register.filter
def ago(value):
    if not value:
        return '—'
    if timezone.is_naive(value):
        value = timezone.make_aware(value, timezone.get_current_timezone())
    return timesince(value, timezone.now()) + ' ago'


@register.filter
def money(value):
    return '₹' + str(inr(value))

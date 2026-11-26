from django.db.utils import OperationalError, ProgrammingError

from .navigation import MODULES


def shell(request):
    payload = {'modules': MODULES, 'store': None, 'sim': None, 'open_alerts': 0}
    try:
        from .models import Alert, SimulatorState, StoreSetting
        payload['store'] = StoreSetting.objects.first()
        payload['sim'] = SimulatorState.objects.first()
        payload['open_alerts'] = Alert.objects.filter(status='Open').count()
    except (OperationalError, ProgrammingError):
        pass
    return payload

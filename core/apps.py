import os
import sys

from django.apps import AppConfig


class CoreConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'core'

    def ready(self):
        skip = {'makemigrations', 'migrate', 'seed_data', 'collectstatic', 'test', 'shell'}
        if any(command in sys.argv for command in skip):
            return
        if 'runserver' in sys.argv and os.environ.get('RUN_MAIN') != 'true':
            return
        from core.services.simulation import start_simulator
        start_simulator()

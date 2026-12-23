"""Trae de Google Drive las fotos de las hojas, despues de restaurar un respaldo.

    python manage.py setup_couch --datos respaldo-AAAA-MM-DD_HHMM.json   # primero los datos
    python manage.py restaurar_hojas                                     # despues las fotos

Usa las mismas variables que respaldo_drive. Se puede repetir: solo trae las que faltan.
"""
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from api import respaldo
from api.respaldo import ErrorRespaldo


class Command(BaseCommand):
    help = 'Trae de Google Drive las fotos de las hojas que faltan'

    def handle(self, *args, **opciones):
        try:
            token = respaldo.token_acceso(settings.DRIVE_CLIENT_ID, settings.DRIVE_CLIENT_SECRET, settings.DRIVE_REFRESH_TOKEN)
            cuantas, perdidas = respaldo.restaurar_hojas(respaldo.Drive(token), settings.DRIVE_CARPETA)
        except ErrorRespaldo as e:
            raise CommandError(str(e))
        self.stdout.write(f'Hojas restauradas: {cuantas}')
        if perdidas:
            raise CommandError(f'No estan en Drive: {", ".join(perdidas)}')

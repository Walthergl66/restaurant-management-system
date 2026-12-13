import os
import subprocess
import sys
from pathlib import Path

from config import ConfigError, cargar_config

root = Path(__file__).resolve().parent
try:
    c = cargar_config()
except ConfigError as error:
    print(error)
    raise SystemExit(1)
expo = root.parent / 'mobile' / 'node_modules' / 'expo' / 'bin' / 'cli'
if not expo.exists():
    print('Instala las dependencias de mobile/ con npm install')
    raise SystemExit(1)
environment = os.environ.copy()
environment['EXPO_PUBLIC_API_URL'] = f'http://{c.mobile_host}:{c.mobile_port}/api/v1'
print('API de presentación', environment['EXPO_PUBLIC_API_URL'], flush=True)
raise SystemExit(subprocess.call(['node', str(expo), 'start', '--clear', *sys.argv[1:]],
                                 cwd=root.parent / 'mobile', env=environment))

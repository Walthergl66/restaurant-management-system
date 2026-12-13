import os
import subprocess
import sys
from pathlib import Path
from operaciones import MOBILE_HOST

root = Path(__file__).resolve().parent
environment = os.environ.copy()
environment['EXPO_PUBLIC_API_URL'] = f'http://{MOBILE_HOST}:2325/api/v1'
print('API de presentación', environment['EXPO_PUBLIC_API_URL'], flush=True)
expo = root.parent / 'mobile' / 'node_modules' / 'expo' / 'bin' / 'cli'
raise SystemExit(subprocess.call(['node', str(expo), 'start', '--clear', *sys.argv[1:]],
                                 cwd=root.parent / 'mobile', env=environment))

import asyncio
import socket
import sys
from pathlib import Path

import pytest
from aiohttp import web

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))


def puerto_libre() -> int:
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]



@pytest.fixture
def backend_falso(aiohttp_server):
    async def crear(nombre: str, *, ready_status: int = 200, health_status: int = 200,
                    demora: float = 0.0):
        async def ready(request):
            await asyncio.sleep(demora)
            cuerpo = {'status': 'READY' if ready_status == 200 else 'NOT_READY',
                      'instance_id': nombre, 'checks': {'database': 'UP'}}
            return web.json_response(cuerpo, status=ready_status)

        async def health(request):
            await asyncio.sleep(demora)
            return web.json_response({'status': 'UP'}, status=health_status)

        async def cualquiera(request):
            request.app['visitas'][0] += 1
            return web.json_response({'instance': nombre,
                                      'xff': request.headers.get('X-Forwarded-For'),
                                      'path': request.path})

        async def ws(request):
            sock = web.WebSocketResponse()
            await sock.prepare(request)
            await sock.send_str('hola')
            await sock.close(code=4000)
            return sock

        async def login(request):
            return web.Response(text='login')

        app = web.Application()
        app['visitas'] = [0]  # lista: la app ya iniciada no admite reasignar claves
        app.router.add_get('/api/ready', ready)
        app.router.add_get('/actuator/health', health)
        app.router.add_get('/ws', ws)
        app.router.add_get('/login', login)
        app.router.add_route('*', '/api/{cola:.*}', cualquiera)
        return await aiohttp_server(app)

    return crear

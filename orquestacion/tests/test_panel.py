import time
from dataclasses import replace

import aiohttp
import pytest

from config import Config
from docker_cli import DockerError
from estado import nuevo_estado
from panel import crear_app_panel
from tests.conftest import puerto_libre

H = {'Host': '127.0.0.1:9191', 'Origin': 'http://127.0.0.1:9191'}


class Fakes:
    def __init__(self, error=None):
        self.llamadas = []
        self.refrescos = 0
        self.error = error

    async def docker(self, *args):
        self.llamadas.append(args)
        if self.error:
            raise self.error
        return ''

    async def refrescar(self):
        self.refrescos += 1


@pytest.fixture
async def montar(aiohttp_client):
    sesiones = []

    async def _montar(config=None, error=None):
        config = config or Config()
        estado = nuevo_estado()
        fakes = Fakes(error)
        sesion = aiohttp.ClientSession()
        sesiones.append(sesion)
        cliente = await aiohttp_client(
            crear_app_panel(config, estado, sesion, fakes.docker, fakes.refrescar))
        return cliente, estado, fakes

    yield _montar
    for s in sesiones:
        await s.close()


async def test_host_distinto_403_indica_127(montar):
    cliente, _, _ = await montar()
    r = await cliente.get('/state', headers={'Host': 'localhost:9191'})
    assert r.status == 403
    assert '127.0.0.1' in await r.text()


async def test_post_sin_origin_403(montar):
    cliente, _, _ = await montar()
    r = await cliente.post('/test', headers={'Host': '127.0.0.1:9191'}, allow_redirects=False)
    assert r.status == 403


async def test_state_devuelve_claves(montar):
    cliente, _, _ = await montar()
    r = await cliente.get('/state', headers=H)
    datos = await r.json()
    assert r.status == 200
    assert 'selected' in datos and 'backendPorts' in datos


async def test_cortar_ruta_redirige(montar):
    cliente, estado, _ = await montar()
    r = await cliente.post('/route/web/0/off', headers=H, allow_redirects=False)
    assert r.status == 303
    assert estado.enabled['web'][0] is False


async def test_ruta_invalida_404(montar):
    cliente, _, _ = await montar()
    r = await cliente.post('/route/web/2/off', headers=H, allow_redirects=False)
    assert r.status == 404


async def test_power_ocupado_409_html(montar):
    cliente, estado, _ = await montar()
    estado.busy = True
    r = await cliente.post('/power/stop/0', headers=H, allow_redirects=False)
    assert r.status == 409
    assert r.content_type == 'text/html'


async def test_power_docker_error_502(montar):
    cliente, estado, _ = await montar(error=DockerError('Docker: boom'))
    r = await cliente.post('/power/stop/0', headers=H, allow_redirects=False)
    assert r.status == 502
    assert 'boom' in await r.text()
    assert estado.busy is False
    assert estado.backends[0].stopping is False


async def test_encender_no_creado_409_con_comando(montar):
    cliente, estado, fakes = await montar()
    estado.backends[1].docker = 'missing'
    r = await cliente.post('/power/start/1', headers=H, allow_redirects=False)
    assert r.status == 409
    assert 'create --no-build' in await r.text()
    assert fakes.llamadas == []


async def test_encender_marca_arrancando(montar):
    cliente, estado, fakes = await montar()
    r = await cliente.post('/power/start/0', headers=H, allow_redirects=False)
    assert r.status == 303
    assert estado.backends[0].starting_until > time.monotonic()
    assert fakes.refrescos == 1
    assert fakes.llamadas == [('start', 'restaurante-backend')]


async def test_confirmar_objetivo_invalido_404(montar):
    cliente, _, _ = await montar()
    r = await cliente.post('/confirm/x', headers=H, allow_redirects=False)
    assert r.status == 404


async def test_probar_flujo_con_canal_caido_502(montar):
    config = replace(Config(), web_port=puerto_libre(), mobile_port=puerto_libre())
    cliente, _, _ = await montar(config)
    r = await cliente.post('/test', headers=H, allow_redirects=False)
    assert r.status == 502


async def test_vista_caida_503(montar):
    config = replace(Config(), vista_url=f'http://127.0.0.1:{puerto_libre()}')
    cliente, _, _ = await montar(config)
    r = await cliente.get('/', headers=H)
    assert r.status == 503


async def test_apagar_limpia_arrancando(montar):
    cliente, estado, _ = await montar()
    await cliente.post('/power/start/0', headers=H, allow_redirects=False)
    assert estado.backends[0].starting_until > 0
    r = await cliente.post('/power/stop/0', headers=H, allow_redirects=False)
    assert r.status == 303
    assert estado.backends[0].starting_until == 0


async def test_vista_recibe_cabeceras_del_cliente(montar, aiohttp_server):
    from aiohttp import web

    async def eco(request):
        return web.json_response({k: request.headers.get(k) for k in
                                  ('RSC', 'Next-Router-State-Tree', 'Host')})

    app = web.Application()
    app.router.add_get('/{cola:.*}', eco)
    vista = await aiohttp_server(app)
    config = replace(Config(), vista_url=str(vista.make_url('')).rstrip('/'))
    cliente, _, _ = await montar(config)
    r = await cliente.get('/?_rsc=x', headers={**H, 'RSC': '1', 'Next-Router-State-Tree': 'abc'})
    datos = await r.json()
    assert datos['RSC'] == '1'
    assert datos['Next-Router-State-Tree'] == 'abc'
    assert datos['Host'] != '127.0.0.1:9191'

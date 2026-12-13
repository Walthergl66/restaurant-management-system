from dataclasses import replace

import aiohttp
import pytest

from config import Config
from estado import nuevo_estado
from proxy import _codigo_cierre, crear_app_proxy
from tests.conftest import puerto_libre


def _url(servidor) -> str:
    return str(servidor.make_url('')).rstrip('/')


async def _preparar(backend_falso, primero=None):
    b1, b2 = await backend_falso('b1'), await backend_falso('b2')
    url1 = primero or _url(b1)
    config = replace(Config(), backends=(url1, _url(b2)), frontend=_url(b1))
    estado = nuevo_estado()
    for b in estado.backends:
        b.ready = True
    return b1, b2, config, estado


async def _cliente(aiohttp_client, canal, config, estado, sesion):
    return await aiohttp_client(crear_app_proxy(canal, config, estado, sesion))


async def test_web_usa_backend_1(backend_falso, aiohttp_client):
    _, _, config, estado = await _preparar(backend_falso)
    async with aiohttp.ClientSession(auto_decompress=False) as sesion:
        cliente = await _cliente(aiohttp_client, 'web', config, estado, sesion)
        resp = await cliente.get('/api/v1/x')
        assert (await resp.json())['instance'] == 'b1'


async def test_movil_usa_backend_2(backend_falso, aiohttp_client):
    _, _, config, estado = await _preparar(backend_falso)
    async with aiohttp.ClientSession(auto_decompress=False) as sesion:
        cliente = await _cliente(aiohttp_client, 'mobile', config, estado, sesion)
        resp = await cliente.get('/api/v1/x')
        assert (await resp.json())['instance'] == 'b2'


async def test_sin_ruta_503(backend_falso, aiohttp_client):
    _, _, config, estado = await _preparar(backend_falso)
    estado.enabled['web'] = [False, False]
    async with aiohttp.ClientSession(auto_decompress=False) as sesion:
        cliente = await _cliente(aiohttp_client, 'web', config, estado, sesion)
        resp = await cliente.get('/api/v1/x')
        assert resp.status == 503
        assert (await resp.json()) == {'detail': 'Sin ruta disponible'}
    assert estado.history[0].status == 503


async def test_movil_ruta_no_api_404(backend_falso, aiohttp_client):
    _, _, config, estado = await _preparar(backend_falso)
    async with aiohttp.ClientSession(auto_decompress=False) as sesion:
        cliente = await _cliente(aiohttp_client, 'mobile', config, estado, sesion)
        resp = await cliente.get('/login')
        assert resp.status == 404


async def test_web_ruta_no_api_va_al_frontend(backend_falso, aiohttp_client):
    _, _, config, estado = await _preparar(backend_falso)
    async with aiohttp.ClientSession(auto_decompress=False) as sesion:
        cliente = await _cliente(aiohttp_client, 'web', config, estado, sesion)
        resp = await cliente.get('/login')
        assert resp.status == 200
        assert await resp.text() == 'login'
    assert len(estado.history) == 0


async def test_agrega_x_forwarded_for(backend_falso, aiohttp_client):
    _, _, config, estado = await _preparar(backend_falso)
    async with aiohttp.ClientSession(auto_decompress=False) as sesion:
        cliente = await _cliente(aiohttp_client, 'web', config, estado, sesion)
        resp = await cliente.get('/api/v1/x')
        assert (await resp.json())['xff'] == '127.0.0.1'


async def test_traza_sin_query(backend_falso, aiohttp_client):
    _, _, config, estado = await _preparar(backend_falso)
    async with aiohttp.ClientSession(auto_decompress=False) as sesion:
        cliente = await _cliente(aiohttp_client, 'web', config, estado, sesion)
        resp = await cliente.get('/api/v1/x?token=abc')
        await resp.read()
    assert estado.history[0].path == '/api/v1/x'
    assert estado.history[0].status == 200


async def test_get_reintenta_en_otra_replica(backend_falso, aiohttp_client):
    _, _, config, estado = await _preparar(
        backend_falso, primero=f'http://127.0.0.1:{puerto_libre()}')
    async with aiohttp.ClientSession(auto_decompress=False) as sesion:
        cliente = await _cliente(aiohttp_client, 'web', config, estado, sesion)
        resp = await cliente.get('/api/v1/x')
        assert (await resp.json())['instance'] == 'b2'
    assert estado.backends[0].ready is False
    assert estado.history[0].backend == 1
    assert estado.history[0].status == 200


async def test_post_no_reintenta(backend_falso, aiohttp_client):
    _, b2, config, estado = await _preparar(
        backend_falso, primero=f'http://127.0.0.1:{puerto_libre()}')
    async with aiohttp.ClientSession(auto_decompress=False) as sesion:
        cliente = await _cliente(aiohttp_client, 'web', config, estado, sesion)
        resp = await cliente.post('/api/v1/x', data=b'{}')
        assert resp.status == 502
        assert (await resp.json()) == {'detail': 'Destino no disponible'}
    assert b2.app['visitas'][0] == 0
    assert estado.backends[0].ready is False
    assert estado.history[0].status == 502


async def test_ws_cierre_upstream_limpia_sockets(backend_falso, aiohttp_client):
    _, _, config, estado = await _preparar(backend_falso)
    async with aiohttp.ClientSession(auto_decompress=False) as sesion:
        cliente = await _cliente(aiohttp_client, 'web', config, estado, sesion)
        async with cliente.ws_connect('/ws') as ws:
            msg = await ws.receive()
            assert msg.type == aiohttp.WSMsgType.TEXT and msg.data == 'hola'
            msg = await ws.receive()
            assert msg.type == aiohttp.WSMsgType.CLOSE
            assert msg.data == 4000
    assert estado.sockets[('web', 0)] == set()
    assert estado.history[0].method == 'WS'
    assert estado.history[0].status == 101


@pytest.mark.parametrize('codigo, esperado', [(None, 1000), (1005, 1000), (1006, 1000),
                                              (1000, 1000), (4000, 4000), (1011, 1011)])
def test_codigo_cierre_reservado_se_normaliza(codigo, esperado):
    assert _codigo_cierre(codigo) == esperado

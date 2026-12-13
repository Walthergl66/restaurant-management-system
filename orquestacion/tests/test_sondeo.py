import time
from dataclasses import replace

import aiohttp

from config import Config
from estado import nuevo_estado
from sondeo import refrescar
from tests.conftest import puerto_libre


def _url(servidor) -> str:
    return str(servidor.make_url('')).rstrip('/')


async def _docker_ok(nombres):
    return {n: 'running' for n in nombres}


async def _correr(urls, frontend, estado=None, docker=_docker_ok, **kw):
    estado = estado or nuevo_estado()
    config = replace(Config(), backends=tuple(urls), frontend=frontend)
    async with aiohttp.ClientSession() as sesion:
        await refrescar(estado, config, sesion, docker, **kw)
    return estado


async def test_listo_con_ambas_sondas(backend_falso):
    b1, b2 = await backend_falso('b1'), await backend_falso('b2')
    estado = await _correr((_url(b1), _url(b2)), _url(b1))
    assert estado.backends[0].ready
    assert estado.backends[0].instance == 'b1'
    assert estado.backends[0].database == 'UP'
    assert estado.backends[1].instance == 'b2'
    assert estado.frontend is True
    assert estado.backends[0].docker == 'running'


async def test_no_listo_si_actuator_falla(backend_falso):
    b1, b2 = await backend_falso('b1', health_status=503), await backend_falso('b2')
    estado = await _correr((_url(b1), _url(b2)), _url(b1))
    assert estado.backends[0].ready is False
    assert estado.backends[0].responding is True
    assert estado.backends[1].ready is True


async def test_replica_sin_servidor(backend_falso):
    b1 = await backend_falso('b1')
    estado = await _correr((_url(b1), f'http://127.0.0.1:{puerto_libre()}'), _url(b1))
    assert estado.backends[1].responding is False
    assert estado.backends[1].ready is False


async def test_docker_missing_se_refleja(backend_falso):
    b1, b2 = await backend_falso('b1'), await backend_falso('b2')

    async def docker(nombres):
        return {nombres[0]: 'running', nombres[1]: 'missing'}

    estado = await _correr((_url(b1), _url(b2)), _url(b1), docker=docker)
    assert estado.backends[1].docker == 'missing'


async def test_starting_se_limpia_al_estar_listo(backend_falso):
    b1, b2 = await backend_falso('b1'), await backend_falso('b2')
    estado = nuevo_estado()
    estado.backends[0].starting_until = time.monotonic() + 60
    await _correr((_url(b1), _url(b2)), _url(b1), estado=estado)
    assert estado.backends[0].starting_until == 0


async def test_sonda_lenta_no_bloquea_otra(backend_falso):
    b1 = await backend_falso('b1', demora=2)
    b2 = await backend_falso('b2')
    inicio = time.monotonic()
    estado = await _correr((_url(b1), _url(b2)), _url(b2), timeout_sonda=0.3)
    assert time.monotonic() - inicio < 1.5
    assert estado.backends[0].ready is False
    assert estado.backends[1].ready is True


async def test_checks_no_dict_no_rompe(backend_falso, aiohttp_server):
    from aiohttp import web

    async def ready(request):
        return web.json_response({'status': 'READY', 'instance_id': 'raro', 'checks': ['x']})

    async def health(request):
        return web.json_response({'status': 'UP'})

    app = web.Application()
    app.router.add_get('/api/ready', ready)
    app.router.add_get('/actuator/health', health)
    raro, b2 = await aiohttp_server(app), await backend_falso('b2')
    estado = await _correr((_url(raro), _url(b2)), _url(b2))
    assert estado.backends[0].ready is True
    assert estado.backends[0].database is None
    assert estado.backends[1].database == 'UP'

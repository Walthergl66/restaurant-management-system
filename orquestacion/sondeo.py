"""Sondeo concurrente de Docker, frontend y réplicas del backend."""
import asyncio
import logging
from collections.abc import Awaitable, Callable, Sequence

from aiohttp import ClientError, ClientSession, ClientTimeout

from config import Config
from estado import Estado

log = logging.getLogger(__name__)

EstadosDocker = Callable[[Sequence[str]], Awaitable[dict[str, str]]]


async def _sondear(sesion: ClientSession, url: str, timeout: float) -> tuple[int | None, object]:
    """Devuelve (estado HTTP, JSON o None); estado None si no hubo respuesta."""
    try:
        async with sesion.get(url, timeout=ClientTimeout(total=timeout)) as r:
            try:
                cuerpo = await r.json(content_type=None)
            except (ValueError, ClientError):
                cuerpo = None
            return r.status, cuerpo
    except (ClientError, OSError, asyncio.TimeoutError):
        return None, None


async def refrescar(estado: Estado, config: Config, sesion: ClientSession,
                    estados_docker: EstadosDocker, timeout_sonda: float = 3.0) -> None:
    n = len(config.backends)
    resultados = await asyncio.gather(
        estados_docker(config.contenedores),
        _sondear(sesion, f'{config.frontend}/login', timeout_sonda),
        *(_sondear(sesion, f'{base}/api/ready', timeout_sonda) for base in config.backends),
        *(_sondear(sesion, f'{base}/actuator/health', timeout_sonda) for base in config.backends),
    )
    docker, (frontend, _) = resultados[0], resultados[1]
    readys, healths = resultados[2:2 + n], resultados[2 + n:]
    estado.frontend = frontend == 200
    for i, backend in enumerate(estado.backends[:n]):
        (st_ready, cuerpo), (st_health, _) = readys[i], healths[i]
        cuerpo = cuerpo if isinstance(cuerpo, dict) else {}
        backend.docker = docker.get(config.contenedores[i], 'unknown')
        backend.responding = st_ready is not None or st_health is not None
        backend.ready = (st_ready == 200 and st_health == 200
                         and cuerpo.get('status') == 'READY')
        checks = cuerpo.get('checks')
        backend.database = checks.get('database') if isinstance(checks, dict) else None
        backend.instance = cuerpo.get('instance_id')
        if backend.ready:
            backend.starting_until = 0.0


async def bucle_sondeo(estado: Estado, config: Config, sesion: ClientSession,
                       estados_docker: EstadosDocker, intervalo: float = 4.0) -> None:
    while True:
        try:
            await refrescar(estado, config, sesion, estados_docker)
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception('Falló el sondeo de réplicas')
        await asyncio.sleep(intervalo)

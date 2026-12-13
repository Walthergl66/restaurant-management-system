"""Composición del orquestador: arma módulos y abre los tres puertos."""
import asyncio
import contextlib
import logging

from aiohttp import ClientSession, ClientTimeout, web

from config import Config, cargar_config
from docker_cli import ejecutar_docker, estados_contenedores
from estado import nuevo_estado
from panel import crear_app_panel
from proxy import crear_app_proxy
from sondeo import bucle_sondeo, refrescar

log = logging.getLogger('orquestacion')


async def main(config: Config | None = None) -> None:
    logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')
    config = config or cargar_config()
    estado = nuevo_estado()
    sesion = ClientSession(timeout=ClientTimeout(total=None, sock_connect=5, sock_read=90),
                           auto_decompress=False)

    async def actualizar() -> None:
        await refrescar(estado, config, sesion, estados_contenedores)

    apps = [('panel', '127.0.0.1', config.panel_port,
             crear_app_panel(config, estado, sesion, ejecutar_docker, actualizar)),
            ('web', '127.0.0.1', config.web_port,
             crear_app_proxy('web', config, estado, sesion)),
            ('mobile', config.mobile_host, config.mobile_port,
             crear_app_proxy('mobile', config, estado, sesion))]
    runners: list[web.AppRunner] = []
    tarea = None
    try:
        for _, host, puerto, app in apps:
            runner = web.AppRunner(app, access_log=None)
            runners.append(runner)
            await runner.setup()
            try:
                await web.TCPSite(runner, host, puerto).start()
            except OSError:
                log.error('No se pudo abrir %s:%s: puerto ocupado o MOBILE_HOST no pertenece a este equipo',
                          host, puerto)
                raise SystemExit(1) from None
        await actualizar()
        tarea = asyncio.create_task(bucle_sondeo(estado, config, sesion, estados_contenedores))
        log.info('Panel disponible en %s', config.panel_origin)
        await asyncio.Event().wait()
    finally:
        if tarea:
            tarea.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await tarea
        for runner in runners:
            await runner.cleanup()
        await sesion.close()

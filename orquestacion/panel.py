"""Panel de control: rutas aiohttp con respuestas legibles."""
import asyncio
import logging
import time
from collections.abc import Awaitable, Callable

from aiohttp import ClientError, ClientSession, ClientTimeout, web

from config import Config
from docker_cli import DockerError
from estado import CANALES, Estado, a_json, cerrar_sockets
from paginas import pagina_confirmar, pagina_mensaje

log = logging.getLogger(__name__)
DockerFn = Callable[..., Awaitable[str]]  # misma firma que ejecutar_docker

COMANDO_CREAR = ('docker compose --env-file ../backend/.env --env-file ../frontend/.env '
                 '-f ../docker-compose.yml -f compose.yml create --no-build --no-recreate backend-2')
SEGUNDOS_ARRANQUE = 60
SALTADAS = ('host', 'connection', 'upgrade', 'content-length', 'transfer-encoding')


def crear_app_panel(config: Config, estado: Estado, sesion: ClientSession,
                    docker: DockerFn, refrescar: Callable[[], Awaitable[None]]) -> web.Application:
    host_permitido = f'127.0.0.1:{config.panel_port}'

    @web.middleware
    async def guardia(request: web.Request, handler):
        if request.host != host_permitido:
            return pagina_mensaje('Acceso no permitido',
                                  f'Abre el panel en {config.panel_origin}', 403)
        if request.method == 'POST' and request.headers.get('Origin') != config.panel_origin:
            return pagina_mensaje('Acceso no permitido',
                                  'La petición no proviene del panel.', 403)
        return await handler(request)

    async def state(request):
        return web.json_response(a_json(estado, config))

    async def confirm(request):
        objetivo = request.match_info['objetivo']
        if objetivo not in ('0', '1', 'both'):
            raise web.HTTPNotFound()
        return pagina_confirmar(objetivo)

    async def route(request):
        canal, i, modo = (request.match_info[k] for k in ('canal', 'i', 'modo'))
        if canal not in CANALES or i not in ('0', '1') or modo not in ('on', 'off'):
            raise web.HTTPNotFound()
        estado.enabled[canal][int(i)] = modo == 'on'
        if modo == 'off':
            await cerrar_sockets(estado, canal, int(i))
        raise web.HTTPSeeOther('/')

    async def power(request):
        accion, objetivo = request.match_info['accion'], request.match_info['objetivo']
        if accion not in ('start', 'stop') or objetivo not in ('0', '1', 'both'):
            raise web.HTTPNotFound()
        if estado.busy:
            return pagina_mensaje('Operación en curso',
                                  'Espera a que termine la operación anterior e inténtalo de nuevo.',
                                  409)
        ids = [0, 1] if objetivo == 'both' else [int(objetivo)]
        if accion == 'start' and any(estado.backends[i].docker == 'missing' for i in ids):
            return pagina_mensaje(
                'Contenedor no creado',
                'Un contenedor de backend no existe todavía. Créalo una vez con este comando y vuelve a intentarlo.',
                409, detalle=COMANDO_CREAR)
        if accion == 'stop':
            ids = [i for i in ids if estado.backends[i].docker != 'missing']
            if not ids:
                return pagina_mensaje('Contenedor no creado',
                                      'No existe ningún contenedor de backend que detener.', 409)
        estado.busy = True
        try:
            for i in ids:
                estado.backends[i].stopping = accion == 'stop'
            resultados = await asyncio.gather(
                *(docker(accion, config.contenedores[i]) for i in ids), return_exceptions=True)
            fallos = []
            for i, resultado in zip(ids, resultados):
                if isinstance(resultado, BaseException):
                    if not isinstance(resultado, DockerError):
                        log.error('Docker %s falló para backend %d', accion, i + 1,
                                  exc_info=resultado)
                    fallos.append(f'Backend {i + 1}: {resultado}')
                else:
                    estado.backends[i].starting_until = (
                        time.monotonic() + SEGUNDOS_ARRANQUE if accion == 'start' else 0.0)
            try:
                await refrescar()
            except Exception:
                log.exception('No se pudo refrescar el estado tras %s', accion)
        except Exception as e:
            log.exception('La acción %s falló', accion)
            return pagina_mensaje('No se pudo completar la operación', str(e), 502)
        finally:
            for i in ids:
                estado.backends[i].stopping = False
            estado.busy = False
        if fallos:
            return pagina_mensaje('Docker no pudo completar la operación',
                                  'Falló la operación en: ' + '; '.join(fallos) + '.', 502)
        raise web.HTTPSeeOther('/')

    async def probar(request):
        async def una(canal):
            async with sesion.get(config.origenes[canal] + '/api/ready',
                                  headers={'x-panel-test': '1'},
                                  timeout=ClientTimeout(total=10)) as r:
                await r.read()

        canales = ('web', 'mobile')
        resultados = await asyncio.gather(*(una(c) for c in canales), return_exceptions=True)
        fallidos = [c for c, r in zip(canales, resultados) if isinstance(r, BaseException)]
        if fallidos:
            return pagina_mensaje('La prueba de flujo falló',
                                  'No respondió el canal: ' + ', '.join(fallidos) + '.', 502)
        raise web.HTTPSeeOther('/')

    async def vista(request):
        if request.method != 'GET':
            raise web.HTTPNotFound()
        try:
            enviadas = {k: v for k, v in request.headers.items() if k.lower() not in SALTADAS}
            async with sesion.get(config.vista_url + request.rel_url.raw_path_qs,
                                  headers=enviadas, timeout=ClientTimeout(total=10)) as r:
                cabeceras = [(k, v) for k, v in r.headers.items()
                             if k.lower() not in ('connection', 'transfer-encoding')]
                return web.Response(body=await r.read(), status=r.status, headers=cabeceras)
        except (ClientError, OSError, asyncio.TimeoutError):
            return pagina_mensaje('La visualización no está disponible',
                                  'Inicia npm start en orquestacion/visualizaciones/', 503)

    app = web.Application(middlewares=[guardia])
    app.router.add_get('/state', state)
    app.router.add_post('/confirm/{objetivo}', confirm)
    app.router.add_post('/route/{canal}/{i}/{modo}', route)
    app.router.add_post('/power/{accion}/{objetivo}', power)
    app.router.add_post('/test', probar)
    app.router.add_route('*', '/{cola:.*}', vista)
    return app

"""Proxy de los canales web y móvil hacia las réplicas del backend o el frontend."""
import asyncio
import logging
import time

from aiohttp import ClientConnectorError, ClientError, ClientSession, WSMsgType, web
from multidict import CIMultiDict

from config import Config
from estado import Estado, Traza, marcar_caido, registrar, seleccionar

log = logging.getLogger(__name__)

SALTO = ('host', 'connection', 'upgrade', 'content-length', 'transfer-encoding', 'x-panel-test',
         'x-forwarded-proto', 'x-forwarded-host')
SIN_REENVIO_RESPUESTA = ('transfer-encoding', 'connection')
REINTENTABLES = ('GET', 'HEAD', 'OPTIONS')
ERRORES = (ClientError, OSError, asyncio.TimeoutError, ConnectionError)


def _cabeceras(request: web.Request, websocket: bool) -> CIMultiDict:
    cabeceras = CIMultiDict((k, v) for k, v in request.headers.items()
                            if k.lower() not in SALTO
                            and not (websocket and k.lower().startswith('sec-websocket-')))
    previas = cabeceras.pop('X-Forwarded-For', None)
    cadena = [v for v in (previas, request.remote) if v]
    if cadena:
        cabeceras['X-Forwarded-For'] = ', '.join(cadena)
    cabeceras['X-Forwarded-Proto'] = 'http'
    cabeceras['X-Forwarded-Host'] = request.host
    return cabeceras


def _codigo_cierre(codigo: int | None) -> int:
    """Los códigos 1005 y 1006 son reservados y no pueden enviarse en un cierre."""
    return 1000 if codigo in (None, 1005, 1006) else codigo


def _ms(inicio: float) -> int:
    return int((time.monotonic() - inicio) * 1000)


def _cerrar_traza(traza: Traza | None, status: int, inicio: float) -> None:
    if traza:
        traza.status, traza.ms = status, _ms(inicio)


async def _reenviar(origen, destino) -> None:
    async for msg in origen:
        if msg.type == WSMsgType.TEXT:
            await destino.send_str(msg.data)
        elif msg.type == WSMsgType.BINARY:
            await destino.send_bytes(msg.data)
        elif msg.type == WSMsgType.PING:
            await destino.ping(msg.data)
        elif msg.type == WSMsgType.PONG:
            await destino.pong(msg.data)


async def _websocket(request, sesion, url, cabeceras, estado, clave, traza, inicio):
    async with sesion.ws_connect(url, headers=cabeceras, autoping=False) as upstream:
        ws = web.WebSocketResponse(autoping=False)
        await ws.prepare(request)
        _cerrar_traza(traza, 101, inicio)
        if clave:
            estado.sockets[clave].add(ws)
        tareas = [asyncio.create_task(_reenviar(ws, upstream)),
                  asyncio.create_task(_reenviar(upstream, ws))]
        try:
            await asyncio.wait(tareas, return_when=asyncio.FIRST_COMPLETED)
            for t in tareas:
                if t.done() and t.exception():
                    log.warning('Relé WebSocket %s interrumpido: %r', request.path, t.exception())
        except Exception:
            log.exception('Relé WebSocket %s falló', request.path)
        finally:
            for t in tareas:
                t.cancel()
            await asyncio.gather(*tareas, return_exceptions=True)
            if clave:
                estado.sockets[clave].discard(ws)
            try:
                await ws.close(code=_codigo_cierre(upstream.close_code))
                await upstream.close(code=_codigo_cierre(ws.close_code))
            except Exception:
                log.exception('Cierre WebSocket %s falló', request.path)
        return ws


async def _http(request, sesion, url, cabeceras, traza, inicio):
    datos = request.content if request.can_read_body else None
    async with sesion.request(request.method, url, headers=cabeceras, data=datos,
                              allow_redirects=False) as respuesta:
        resultado = web.StreamResponse(
            status=respuesta.status,
            headers=[(k, v) for k, v in respuesta.headers.items()
                     if k.lower() not in SIN_REENVIO_RESPUESTA])
        await resultado.prepare(request)
        _cerrar_traza(traza, respuesta.status, inicio)
        try:
            async for trozo in respuesta.content.iter_chunked(65536):
                await resultado.write(trozo)
            await resultado.write_eof()
        except Exception:
            log.exception('Transmisión %s %s interrumpida', request.method, request.path)
        _cerrar_traza(traza, respuesta.status, inicio)
        return resultado


def crear_app_proxy(canal: str, config: Config, estado: Estado,
                    sesion: ClientSession) -> web.Application:
    async def proxy(request: web.Request) -> web.StreamResponse:
        inicio = time.monotonic()
        api = request.path.startswith('/api/') or request.path == '/ws'
        if not api and canal == 'mobile':
            raise web.HTTPNotFound()
        websocket = request.headers.get('Upgrade', '').lower() == 'websocket'
        i = traza = None
        if api:
            i = seleccionar(estado, canal)
            traza = registrar(estado, canal, i, 'WS' if websocket else request.method,
                              request.path, request.headers.get('x-panel-test') == '1')
            if i is None:
                traza.status, traza.ms = 503, 0
                return web.json_response({'detail': 'Sin ruta disponible'}, status=503)
        cabeceras = _cabeceras(request, websocket)
        reintentar = api and not websocket and request.method in REINTENTABLES
        while True:
            destino = config.backends[i] if api else config.frontend
            url = destino + request.rel_url.raw_path_qs
            try:
                if websocket:
                    return await _websocket(request, sesion, url, cabeceras, estado,
                                            (canal, i) if api else None, traza, inicio)
                return await _http(request, sesion, url, cabeceras, traza, inicio)
            except ClientConnectorError:
                if not api:
                    break
                marcar_caido(estado, i)
                otra = seleccionar(estado, canal) if reintentar else None
                if otra is None or otra == i:
                    break
                i, traza.backend, reintentar = otra, otra, False
            except ERRORES:
                break
        _cerrar_traza(traza, 502, inicio)
        return web.json_response({'detail': 'Destino no disponible'}, status=502)

    app = web.Application()
    app.router.add_route('*', '/{path:.*}', proxy)
    return app

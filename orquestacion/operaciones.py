import asyncio
import contextlib
import os
import time
import ipaddress
from pathlib import Path
from aiohttp import ClientError, ClientSession, ClientTimeout, WSMsgType, web
from paginas import pagina_confirmar as confirm

ROOT = Path(__file__).resolve().parent
BACKENDS = ['http://127.0.0.1:8080', 'http://127.0.0.1:8082']
CONTAINERS = ['restaurante-backend', 'restaurante-backend-2']
def mobile_host():
    value = os.environ.get('MOBILE_HOST')
    env_file = ROOT / '.env'
    if not value and env_file.exists():
        for line in env_file.read_text(encoding='utf-8').splitlines():
            if line.strip().startswith('MOBILE_HOST='):
                value = line.split('=', 1)[1].strip()
    value = value or '127.0.0.1'
    if ipaddress.ip_address(value).version != 4 or value == '0.0.0.0':
        raise ValueError('MOBILE_HOST debe ser una dirección IPv4 local concreta')
    return value

MOBILE_HOST = mobile_host()
ORIGINS = {'panel': 'http://127.0.0.1:9191', 'web': 'http://localhost:7071',
           'mobile': f'http://{MOBILE_HOST}:2325'}
state = dict(enabled={'web': [True, True], 'mobile': [True, True]},
             backends=[{}, {}], last={'web': None, 'mobile': None}, count=0,
             history=[], frontend=False, busy=False)
sockets = {(channel, i): set() for channel in ('web', 'mobile') for i in range(2)}
session = None

def selected(channel):
    for i in ([0, 1] if channel == 'web' else [1, 0]):
        if state['enabled'][channel][i] and state['backends'][i].get('ready') and not state['backends'][i].get('stopping'):
            return i
    return None

async def docker(*args):
    proc = await asyncio.create_subprocess_exec('docker', *args, stdout=asyncio.subprocess.PIPE,
                                                stderr=asyncio.subprocess.DEVNULL)
    output, _ = await asyncio.wait_for(proc.communicate(), 45)
    if proc.returncode:
        raise RuntimeError('Docker no pudo completar la operación')
    return output.decode().strip()

async def probe(url):
    try:
        async with session.get(url, timeout=ClientTimeout(total=3)) as resp:
            body = await resp.read()
            return resp.status, body
    except (ClientError, OSError, asyncio.TimeoutError):
        return None, b''

async def refresh():
    import json
    try:
        listing = await docker('ps', '-a', '--filter', 'name=restaurante-backend', '--format', '{{.Names}} {{.State}}')
        states = dict(line.split(' ', 1) for line in listing.splitlines())
    except (OSError, RuntimeError, asyncio.TimeoutError):
        states = {name: 'unknown' for name in CONTAINERS}
    state['frontend'] = (await probe('http://127.0.0.1:7070/login'))[0] == 200
    for i, url in enumerate(BACKENDS):
        (ready, body), (health, _) = await asyncio.gather(probe(url + '/api/ready'), probe(url + '/actuator/health'))
        try:
            info = json.loads(body)
        except (ValueError, TypeError):
            info = {}
        state['backends'][i].update(ready=ready == 200 and health == 200 and info.get('status') == 'READY',
            responding=bool(ready or health), database=info.get('checks', {}).get('database'),
            instance=info.get('instance_id'), docker=states.get(CONTAINERS[i], 'missing'))

async def polling():
    while True:
        await refresh()
        await asyncio.sleep(4)

async def disconnect(channel, i):
    await asyncio.gather(*(ws.close() for ws in list(sockets[channel, i])), return_exceptions=True)

async def admin(request):
    if request.host != '127.0.0.1:9191':
        raise web.HTTPForbidden()
    if request.method == 'POST' and request.headers.get('Origin') != ORIGINS['panel']:
        raise web.HTTPForbidden()
    path = request.path
    if path.startswith('/confirm/') and request.method == 'POST':
        target = path.split('/')[-1]
        if target not in ('0', '1', 'both'):
            raise web.HTTPNotFound()
        return confirm(target)
    if path == '/state':
        return web.json_response({**state, 'selected': {c: selected(c) for c in ('web', 'mobile')},
            'sockets': {c: [len(sockets[c, i]) for i in range(2)] for c in ('web', 'mobile')},
            'urls': ORIGINS, 'backendPorts': ['8080', '8082']})
    if path.startswith('/route/') and request.method == 'POST':
        parts = path.split('/')
        if len(parts) != 5 or parts[2] not in ('web', 'mobile') or parts[3] not in ('0', '1') or parts[4] not in ('on', 'off'):
            raise web.HTTPNotFound()
        channel, i, mode = parts[2], int(parts[3]), parts[4]
        state['enabled'][channel][i] = mode == 'on'
        if mode == 'off':
            await disconnect(channel, i)
        raise web.HTTPSeeOther('/')
    if path.startswith('/power/') and request.method == 'POST':
        parts = path.split('/')
        if len(parts) != 4 or parts[2] not in ('start', 'stop') or parts[3] not in ('0', '1', 'both'):
            raise web.HTTPNotFound()
        if state['busy']:
            raise web.HTTPConflict()
        state['busy'] = True
        ids = [0, 1] if parts[3] == 'both' else [int(parts[3])]
        try:
            for i in ids:
                state['backends'][i]['stopping'] = parts[2] == 'stop'
            await asyncio.gather(*(docker(parts[2], CONTAINERS[i]) for i in ids))
            for i in ids:
                state['backends'][i]['startingUntil'] = int(time.time()*1000)+45000 if parts[2] == 'start' else 0
            await refresh()
            raise web.HTTPSeeOther('/')
        except (OSError, RuntimeError, asyncio.TimeoutError):
            return web.json_response({'error': 'Revisa el estado de Docker.'}, status=502)
        finally:
            for i in ids:
                state['backends'][i]['stopping'] = False
            state['busy'] = False
    if path == '/test' and request.method == 'POST':
        async def test(channel):
            async with session.get(ORIGINS[channel] + '/api/ready', headers={'x-panel-test': '1'}) as response:
                await response.read()
        await asyncio.gather(*(test(c) for c in ('web', 'mobile')))
        raise web.HTTPSeeOther('/')
    if request.method == 'GET':
        try:
            async with session.get('http://127.0.0.1:9192' + request.rel_url.raw_path_qs) as response:
                headers = [(k, v) for k, v in response.headers.items() if k.lower() not in ('connection', 'transfer-encoding')]
                return web.Response(body=await response.read(), status=response.status, headers=headers)
        except (ClientError, OSError, asyncio.TimeoutError):
            return web.Response(text='La visualización Next.js no está disponible.', status=503)
    raise web.HTTPNotFound()

async def proxy(request):
    channel = request.app['channel']
    api = request.path.startswith('/api/') or request.path == '/ws'
    if not api and channel == 'mobile':
        raise web.HTTPNotFound()
    i = selected(channel) if api else None
    target = BACKENDS[i] if api and i is not None else 'http://127.0.0.1:7070'
    trace = None
    started = time.monotonic()
    if api:
        test = request.headers.get('x-panel-test') == '1'
        state['count'] += 1
        trace = dict(id=state['count'], time=int(time.time()*1000), channel=channel, backend=i, test=test,
                     method='WS' if request.headers.get('Upgrade', '').lower() == 'websocket' else request.method,
                     path=request.path[:160], status=None, ms=None)
        state['history'].insert(0, trace)
        del state['history'][100:]
        if not test:
            state['last'][channel] = trace['time']
        if i is None:
            trace.update(status=503, ms=0)
            return web.json_response({'detail': 'Sin ruta disponible'}, status=503)
    headers = {k: v for k, v in request.headers.items() if k.lower() not in
               ('host', 'connection', 'upgrade', 'content-length', 'transfer-encoding', 'x-panel-test')}
    try:
        if request.headers.get('Upgrade', '').lower() == 'websocket':
            for key in list(headers):
                if key.lower().startswith('sec-websocket-'):
                    del headers[key]
            async with session.ws_connect(target + request.rel_url.raw_path_qs, headers=headers, autoping=False) as upstream:
                ws = web.WebSocketResponse(autoping=False)
                await ws.prepare(request)
                if trace:
                    trace.update(status=101, ms=int((time.monotonic()-started)*1000))
                    sockets[channel, i].add(ws)
                async def relay(source, dest):
                    async for msg in source:
                        if msg.type == WSMsgType.TEXT: await dest.send_str(msg.data)
                        elif msg.type == WSMsgType.BINARY: await dest.send_bytes(msg.data)
                        elif msg.type == WSMsgType.PING: await dest.ping(msg.data)
                        elif msg.type == WSMsgType.PONG: await dest.pong(msg.data)
                    await dest.close()
                await asyncio.gather(relay(ws, upstream), relay(upstream, ws))
                if trace: sockets[channel, i].discard(ws)
                return ws
        async with session.request(request.method, target + request.rel_url.raw_path_qs, headers=headers,
                                   data=request.content if request.can_read_body else None, allow_redirects=False) as response:
            excluded = {'transfer-encoding', 'connection'}
            result = web.StreamResponse(status=response.status, headers=[(k,v) for k,v in response.headers.items() if k.lower() not in excluded])
            await result.prepare(request)
            async for chunk in response.content.iter_chunked(65536): await result.write(chunk)
            await result.write_eof()
            if trace: trace.update(status=response.status, ms=int((time.monotonic()-started)*1000))
            return result
    except (ClientError, OSError, asyncio.TimeoutError, ConnectionError):
        if trace: trace.update(status=502, ms=int((time.monotonic()-started)*1000))
        return web.json_response({'detail': 'Destino no disponible'}, status=502)

async def main():
    global session
    session = ClientSession(timeout=ClientTimeout(total=90), auto_decompress=False)
    runners = []
    for name, port, host in [('panel', 9191, '127.0.0.1'), ('web', 7071, '127.0.0.1'), ('mobile', 2325, MOBILE_HOST)]:
        app = web.Application(client_max_size=100*1024*1024)
        app['channel'] = name
        app.router.add_route('*', '/{path:.*}', admin if name == 'panel' else proxy)
        runner = web.AppRunner(app, access_log=None)
        await runner.setup()
        await web.TCPSite(runner, host, port).start()
        runners.append(runner)
    await refresh()
    task = asyncio.create_task(polling())
    print('Panel disponible en', ORIGINS['panel'], flush=True)
    try:
        await asyncio.Event().wait()
    finally:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError): await task
        for runner in runners: await runner.cleanup()
        await session.close()


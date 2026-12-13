from aiohttp import web

def confirm(target):
    label = 'ambos backends' if target == 'both' else 'backend ' + str(int(target)+1)
    return web.Response(text=f"""<!doctype html><html lang="es"><head><meta charset="utf-8">
<title>Confirmar apagado</title></head>
<body><main class="wrap"><section class="traffic"><h1>¿Apagar {label}?</h1>
<p>Se detendrán contenedores reales y las operaciones en curso podrían fallar.</p>
<div class="actions"><a href="/">Cancelar</a><form method="post" action="/power/stop/{target}">
<button class="danger">Confirmar apagado</button></form></div></section></main></body></html>""", content_type='text/html')

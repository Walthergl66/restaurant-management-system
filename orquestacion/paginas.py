from html import escape

from aiohttp import web

ESTILO = (
    '<style>'
    'body{margin:0;background:#f5f7fa;color:#20283a;font:14px "Segoe UI",sans-serif}'
    '.wrap{max-width:560px;margin:60px auto;padding:0 16px}'
    '.caja{background:#fff;border:1px solid #dfe4eb;border-radius:17px;padding:28px}'
    'h1{margin:0 0 12px;font-size:22px}'
    'p{color:#667084;line-height:1.5}'
    'pre{background:#f5f7fa;border:1px solid #dfe4eb;border-radius:9px;padding:12px;'
    'white-space:pre-wrap;word-break:break-all;font-size:12px}'
    '.acciones{display:flex;align-items:center;gap:16px;margin-top:20px}'
    'a{color:#4765bb}'
    'button{font:600 14px "Segoe UI",sans-serif;border:1px solid #d7dce4;background:#fff;'
    'color:#263044;border-radius:9px;padding:10px 15px;cursor:pointer}'
    'button:hover{background:#f1f4f8}'
    'button:focus-visible,a:focus-visible{outline:3px solid #496ad8}'
    'button.danger{color:#b82e31}'
    '</style>'
)


def _documento(titulo: str, cuerpo: str) -> str:
    return (
        '<!doctype html><html lang="es"><head><meta charset="utf-8">'
        f'<title>{escape(titulo)}</title>{ESTILO}</head>'
        f'<body><main class="wrap"><section class="caja">{cuerpo}</section></main></body></html>'
    )


def _respuesta(cuerpo: str, status: int = 200) -> web.Response:
    return web.Response(text=cuerpo, content_type='text/html', charset='utf-8', status=status)


def pagina_confirmar(objetivo: str) -> web.Response:
    etiqueta = 'ambos backends' if objetivo == 'both' else 'backend ' + str(int(objetivo) + 1)
    cuerpo = (
        f'<h1>¿Apagar {etiqueta}?</h1>'
        '<p>Se detendrán contenedores reales y las operaciones en curso podrían fallar.</p>'
        '<div class="acciones"><a href="/">Cancelar</a>'
        f'<form method="post" action="/power/stop/{objetivo}">'
        '<button class="danger">Confirmar apagado</button></form></div>'
    )
    return _respuesta(_documento('Confirmar apagado', cuerpo))


def pagina_mensaje(titulo: str, texto: str, status: int = 200,
                   detalle: str | None = None) -> web.Response:
    bloque_detalle = f'<pre>{escape(detalle)}</pre>' if detalle is not None else ''
    cuerpo = (
        f'<h1>{escape(titulo)}</h1>'
        f'<p>{escape(texto)}</p>'
        f'{bloque_detalle}'
        '<div class="acciones"><a href="/">Volver al panel</a></div>'
    )
    return _respuesta(_documento(titulo, cuerpo), status)

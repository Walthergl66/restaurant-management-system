from paginas import pagina_confirmar, pagina_mensaje


def test_mensaje_escapa_html():
    respuesta = pagina_mensaje('<script>x</script>', '<b>texto</b>', detalle='<i>d</i>')
    cuerpo = respuesta.text
    assert '&lt;script&gt;' in cuerpo
    assert '<script>x</script>' not in cuerpo
    assert '&lt;b&gt;texto&lt;/b&gt;' in cuerpo
    assert '&lt;i&gt;d&lt;/i&gt;' in cuerpo


def test_mensaje_status_y_tipo():
    respuesta = pagina_mensaje('Error', 'Docker no responde', status=502)
    assert respuesta.status == 502
    assert respuesta.content_type == 'text/html'
    assert respuesta.charset == 'utf-8'
    assert 'Volver al panel' in respuesta.text
    assert 'href="/"' in respuesta.text


def test_confirmar_both_y_uno():
    ambos = pagina_confirmar('both').text
    assert 'ambos backends' in ambos
    assert 'Confirmar apagado' in ambos
    assert 'action="/power/stop/both"' in ambos

    uno = pagina_confirmar('1').text
    assert 'backend 2' in uno
    assert 'action="/power/stop/1"' in uno

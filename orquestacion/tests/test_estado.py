import time

from config import Config
from estado import cerrar_sockets, a_json, marcar_caido, nuevo_estado, registrar, seleccionar


def estado_listo():
    e = nuevo_estado()
    for b in e.backends:
        b.ready = True
    return e


def test_web_prefiere_backend_1():
    assert seleccionar(estado_listo(), 'web') == 0


def test_movil_prefiere_backend_2():
    assert seleccionar(estado_listo(), 'mobile') == 1


def test_salta_replica_no_lista():
    e = estado_listo()
    e.backends[1].ready = False
    assert seleccionar(e, 'mobile') == 0


def test_ruta_cortada_y_stopping_se_excluyen():
    e = estado_listo()
    e.enabled['web'][0] = False
    e.backends[1].stopping = True
    assert seleccionar(e, 'web') is None


def test_historial_maximo_100_y_ruta_truncada():
    e = nuevo_estado()
    for _ in range(101):
        registrar(e, 'web', 0, 'GET', 'x' * 200, False)
    assert len(e.history) == 100
    assert e.history[0].id == 101
    assert len(e.history[0].path) == 160
    assert e.count == 101


def test_prueba_no_actualiza_last():
    e = nuevo_estado()
    registrar(e, 'web', 0, 'GET', '/', True)
    assert e.last['web'] is None
    registrar(e, 'web', 0, 'GET', '/', False)
    assert e.last['web'] is not None


def test_a_json_conserva_claves():
    d = a_json(nuevo_estado(), Config())
    assert {'enabled', 'backends', 'last', 'count', 'history', 'frontend', 'busy',
            'selected', 'sockets', 'urls', 'backendPorts'} <= set(d)
    assert d['backendPorts'] == ['8080', '8082']
    assert 'starting' in d['backends'][0]
    assert 'starting_until' not in d['backends'][0]


def test_starting_solo_mientras_no_esta_listo():
    e = nuevo_estado()
    e.backends[0].starting_until = time.monotonic() + 60
    assert a_json(e, Config())['backends'][0]['starting'] is True
    e.backends[0].ready = True
    assert a_json(e, Config())['backends'][0]['starting'] is False


def test_marcar_caido():
    e = estado_listo()
    marcar_caido(e, 0)
    assert e.backends[0].ready is False


async def test_cerrar_sockets():
    cerrados = []

    class Falso:
        def __init__(self, fallo=False):
            self.fallo = fallo

        async def close(self):
            cerrados.append(self)
            if self.fallo:
                raise RuntimeError('x')

    e = nuevo_estado()
    e.sockets[('web', 0)] = {Falso(), Falso(True)}
    await cerrar_sockets(e, 'web', 0)
    assert len(cerrados) == 2

import pytest

from config import ConfigError, cargar_config, leer_env


def test_por_defecto_usa_loopback(tmp_path):
    c = cargar_config({}, tmp_path / 'no-existe')
    assert c.mobile_host == '127.0.0.1' and c.backends[0] == 'http://127.0.0.1:8080'


def test_entorno_tiene_prioridad_sobre_archivo(tmp_path):
    (tmp_path / '.env').write_text('MOBILE_HOST=192.168.1.50\n', encoding='utf-8')
    assert cargar_config({'MOBILE_HOST': '10.0.0.7'}, tmp_path / '.env').mobile_host == '10.0.0.7'


def test_leer_env_ignora_comentarios_y_comillas(tmp_path):
    f = tmp_path / '.env'
    f.write_text('# x\n\nMOBILE_HOST="192.168.1.50" # pc\n', encoding='utf-8')
    assert leer_env(f) == {'MOBILE_HOST': '192.168.1.50'}


def test_acepta_ip_tailscale(tmp_path):
    assert cargar_config({'MOBILE_HOST': '100.102.255.118'}, tmp_path / 'x').mobile_host == '100.102.255.118'


@pytest.mark.parametrize('valor', ['8.8.8.8', '0.0.0.0', '255.255.255.255', '::1', 'abc'])
def test_rechaza_mobile_host_invalido(tmp_path, valor):
    with pytest.raises(ConfigError, match='MOBILE_HOST'):
        cargar_config({'MOBILE_HOST': valor}, tmp_path / 'x')


def test_frontend_y_backend_port(tmp_path):
    c = cargar_config({'FRONTEND_PORT': '7171', 'BACKEND_PORT': '9080'}, tmp_path / 'x')
    assert c.frontend == 'http://127.0.0.1:7171' and c.backends[0] == 'http://127.0.0.1:9080'


def test_puerto_invalido(tmp_path):
    with pytest.raises(ConfigError, match='FRONTEND_PORT'):
        cargar_config({'FRONTEND_PORT': 'abc'}, tmp_path / 'x')


def test_env_con_bom_se_respeta(tmp_path):
    f = tmp_path / '.env'
    f.write_bytes('\ufeffMOBILE_HOST=192.168.1.50\n'.encode('utf-8'))
    assert cargar_config({}, f).mobile_host == '192.168.1.50'


def test_env_utf16_error_legible(tmp_path):
    f = tmp_path / '.env'
    f.write_text('MOBILE_HOST=192.168.1.50\n', encoding='utf-16')
    with pytest.raises(ConfigError, match='.env'):
        cargar_config({}, f)


def test_env_ilegible_error_legible(tmp_path, monkeypatch):
    f = tmp_path / '.env'
    f.write_text('MOBILE_HOST=192.168.1.50\n', encoding='utf-8')

    def denegado(self, *args, **kwargs):
        raise PermissionError('Acceso denegado')

    monkeypatch.setattr(type(f), 'read_text', denegado)
    with pytest.raises(ConfigError, match='No se pudo leer'):
        cargar_config({}, f)

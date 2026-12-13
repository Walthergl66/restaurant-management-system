import asyncio
import sys
import time

import pytest

from docker_cli import DockerError, ejecutar_docker, estados_contenedores


def falso(script: str):
    return (sys.executable, '-c', script)


async def test_error_incluye_stderr():
    script = "import sys; sys.stderr.write('Error: No such container: x\\n'); sys.exit(1)"
    with pytest.raises(DockerError) as info:
        await ejecutar_docker('ps', binario=falso(script))
    assert 'No such container' in str(info.value)


async def test_timeout_mata_el_proceso():
    inicio = time.monotonic()
    with pytest.raises(DockerError) as info:
        await ejecutar_docker('ps', timeout=0.3, binario=falso('import time; time.sleep(10)'))
    assert 'no respondió' in str(info.value)
    assert time.monotonic() - inicio < 3


async def test_binario_inexistente():
    with pytest.raises(DockerError) as info:
        await ejecutar_docker('ps', binario=('no-existe-docker-xyz',))
    assert 'No se encontró' in str(info.value)


async def test_estados_por_nombre_exacto():
    script = "print('restaurante-backend running'); print('restaurante-backend-2x exited')"
    res = await estados_contenedores(
        ['restaurante-backend', 'restaurante-backend-2'], binario=falso(script))
    assert res == {'restaurante-backend': 'running', 'restaurante-backend-2': 'missing'}


async def test_estados_docker_caido_unknown():
    res = await estados_contenedores(
        ['restaurante-backend', 'restaurante-backend-2'], binario=falso('import sys; sys.exit(1)'))
    assert res == {'restaurante-backend': 'unknown', 'restaurante-backend-2': 'unknown'}


async def test_estados_docker_colgado_unknown_rapido():
    inicio = time.monotonic()
    res = await estados_contenedores(
        ['restaurante-backend', 'restaurante-backend-2'], timeout=0.3,
        binario=falso('import time; time.sleep(10)'))
    assert res == {'restaurante-backend': 'unknown', 'restaurante-backend-2': 'unknown'}
    assert time.monotonic() - inicio < 3


async def test_oserror_al_lanzar_es_docker_error(monkeypatch):
    async def denegado(*args, **kwargs):
        raise PermissionError('Acceso denegado')

    monkeypatch.setattr(asyncio, 'create_subprocess_exec', denegado)
    with pytest.raises(DockerError) as info:
        await ejecutar_docker('ps')
    assert 'No se pudo ejecutar docker' in str(info.value)
    assert 'Acceso denegado' in str(info.value)

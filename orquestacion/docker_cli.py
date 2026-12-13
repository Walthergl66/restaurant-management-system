"""Cliente mínimo de Docker con errores explicables."""
import asyncio
from collections.abc import Sequence


class DockerError(RuntimeError):
    """Fallo al ejecutar Docker, con un mensaje legible."""


async def ejecutar_docker(*args: str, timeout: float = 45.0,
                          binario: Sequence[str] = ('docker',)) -> str:
    try:
        proc = await asyncio.create_subprocess_exec(
            *binario, *args,
            stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
    except FileNotFoundError as exc:
        raise DockerError(
            'No se encontró el comando docker. ¿Está Docker Desktop instalado y en el PATH?'
        ) from exc
    try:
        salida, errores = await asyncio.wait_for(proc.communicate(), timeout)
    except asyncio.TimeoutError as exc:
        proc.kill()
        await proc.wait()
        raise DockerError(f'Docker no respondió en {timeout:g} s') from exc
    if proc.returncode != 0:
        lineas = [l.strip() for l in errores.decode(errors='replace').splitlines() if l.strip()]
        raise DockerError(f'Docker: {lineas[-1] if lineas else f"código {proc.returncode}"}')
    return salida.decode(errors='replace')


async def estados_contenedores(nombres: Sequence[str],
                               binario: Sequence[str] = ('docker',)) -> dict[str, str]:
    try:
        texto = await ejecutar_docker(
            'ps', '-a', '--format', '{{.Names}} {{.State}}', binario=binario)
    except DockerError:
        return {n: 'unknown' for n in nombres}
    encontrados = {}
    for linea in texto.splitlines():
        partes = linea.split()
        if len(partes) >= 2:
            encontrados[partes[0]] = partes[1]
    return {n: encontrados.get(n, 'missing') for n in nombres}

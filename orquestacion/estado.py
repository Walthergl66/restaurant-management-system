"""Estado del orquestador y selección de réplica, sin variables globales."""
import asyncio
import time
from collections import deque
from dataclasses import asdict, dataclass, field
from urllib.parse import urlsplit

from config import Config

CANALES = ('web', 'mobile')
PREFERENCIAS = {'web': (0, 1), 'mobile': (1, 0)}


@dataclass
class Backend:
    ready: bool = False
    responding: bool = False
    database: str | None = None
    instance: str | None = None
    docker: str = 'unknown'
    stopping: bool = False
    starting_until: float = 0.0  # time.monotonic()


@dataclass
class Traza:
    id: int
    time: int
    channel: str
    backend: int | None
    test: bool
    method: str
    path: str
    status: int | None = None
    ms: int | None = None


@dataclass
class Estado:
    enabled: dict[str, list[bool]] = field(
        default_factory=lambda: {c: [True, True] for c in CANALES})
    backends: list[Backend] = field(default_factory=lambda: [Backend(), Backend()])
    history: deque[Traza] = field(default_factory=lambda: deque(maxlen=100))
    sockets: dict[tuple[str, int], set] = field(
        default_factory=lambda: {(c, i): set() for c in CANALES for i in (0, 1)})
    last: dict[str, int | None] = field(default_factory=lambda: {c: None for c in CANALES})
    count: int = 0
    frontend: bool = False
    busy: bool = False


def nuevo_estado() -> Estado:
    return Estado()


def seleccionar(estado: Estado, canal: str) -> int | None:
    for i in PREFERENCIAS[canal]:
        b = estado.backends[i]
        if estado.enabled[canal][i] and b.ready and not b.stopping:
            return i
    return None


def registrar(estado: Estado, canal: str, backend: int | None, metodo: str,
              ruta: str, prueba: bool) -> Traza:
    estado.count += 1
    traza = Traza(id=estado.count, time=int(time.time() * 1000), channel=canal,
                  backend=backend, test=prueba, method=metodo, path=ruta[:160])
    estado.history.appendleft(traza)
    if not prueba:
        estado.last[canal] = traza.time
    return traza


def marcar_caido(estado: Estado, i: int) -> None:
    estado.backends[i].ready = False


async def cerrar_sockets(estado: Estado, canal: str, i: int) -> None:
    await asyncio.gather(*(ws.close() for ws in list(estado.sockets[(canal, i)])),
                         return_exceptions=True)


def _backend_json(b: Backend) -> dict:
    d = asdict(b)
    d.pop('starting_until')
    d['starting'] = b.starting_until > time.monotonic() and not b.ready
    return d


def a_json(estado: Estado, config: Config) -> dict:
    return {
        'enabled': estado.enabled,
        'backends': [_backend_json(b) for b in estado.backends],
        'last': estado.last,
        'count': estado.count,
        'history': [asdict(t) for t in estado.history],
        'frontend': estado.frontend,
        'busy': estado.busy,
        'selected': {c: seleccionar(estado, c) for c in CANALES},
        'sockets': {c: [len(estado.sockets[(c, i)]) for i in (0, 1)] for c in CANALES},
        'urls': config.origenes,
        'backendPorts': [str(urlsplit(u).port) for u in config.backends],
    }

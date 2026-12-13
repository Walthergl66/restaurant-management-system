"""Configuración del orquestador: entorno, luego orquestacion/.env, luego valores por defecto."""
import ipaddress
import os
import re
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

TAILSCALE = ipaddress.ip_network('100.64.0.0/10')


class ConfigError(ValueError):
    pass


@dataclass(frozen=True)
class Config:
    mobile_host: str = '127.0.0.1'
    panel_port: int = 9191
    web_port: int = 7071
    mobile_port: int = 2325
    vista_url: str = 'http://127.0.0.1:9192'
    frontend: str = 'http://127.0.0.1:7070'
    backends: tuple[str, str] = ('http://127.0.0.1:8080', 'http://127.0.0.1:8082')
    contenedores: tuple[str, str] = ('restaurante-backend', 'restaurante-backend-2')

    @property
    def panel_origin(self) -> str:
        return f'http://127.0.0.1:{self.panel_port}'

    @property
    def origenes(self) -> dict[str, str]:
        return {'panel': self.panel_origin,
                'web': f'http://localhost:{self.web_port}',
                'mobile': f'http://{self.mobile_host}:{self.mobile_port}'}


def leer_env(archivo: Path) -> dict[str, str]:
    try:
        texto = archivo.read_text(encoding='utf-8-sig')
    except FileNotFoundError:
        return {}
    except UnicodeDecodeError:
        raise ConfigError(f'{archivo} debe estar guardado en UTF-8') from None
    except OSError as exc:
        raise ConfigError(f'No se pudo leer {archivo}: {exc.strerror or exc}') from None
    valores: dict[str, str] = {}
    for linea in texto.splitlines():
        linea = linea.strip()
        if not linea or linea.startswith('#') or '=' not in linea:
            continue
        clave, valor = linea.split('=', 1)
        valor = valor.strip()
        if valor[:1] in ('"', "'") and valor.count(valor[0]) >= 2:
            valor = valor[1:valor.index(valor[0], 1)]
        else:
            valor = re.split(r'\s#', valor, maxsplit=1)[0].strip()
        valores[clave.strip()] = valor
    return valores


def _puerto(nombre: str, valor: str) -> int:
    try:
        puerto = int(valor.strip())
    except ValueError:
        raise ConfigError(f'{nombre} debe ser un entero entre 1 y 65535, no {valor!r}') from None
    if not 1 <= puerto <= 65535:
        raise ConfigError(f'{nombre} debe estar entre 1 y 65535, no {puerto}')
    return puerto


def _mobile_host(valor: str) -> str:
    try:
        ip = ipaddress.IPv4Address(valor.strip())
    except ValueError:
        raise ConfigError(f'MOBILE_HOST debe ser una IPv4 privada, de loopback o Tailscale, no {valor!r}') from None
    if ip.is_unspecified or ip == ipaddress.IPv4Address('255.255.255.255'):
        raise ConfigError(f'MOBILE_HOST no puede ser {ip}')
    if not (ip.is_loopback or ip.is_private or ip in TAILSCALE):
        raise ConfigError(f'MOBILE_HOST debe ser una red privada, loopback o Tailscale, no {ip}')
    return str(ip)


def cargar_config(entorno: Mapping[str, str] | None = None, archivo: Path | None = None) -> Config:
    entorno = os.environ if entorno is None else entorno
    archivo = Path(__file__).parent / '.env' if archivo is None else archivo
    valores = {**leer_env(archivo), **{k: v for k, v in entorno.items()
                                       if k in ('MOBILE_HOST', 'FRONTEND_PORT', 'BACKEND_PORT')}}
    cambios: dict = {}
    if 'MOBILE_HOST' in valores:
        cambios['mobile_host'] = _mobile_host(valores['MOBILE_HOST'])
    if 'FRONTEND_PORT' in valores:
        cambios['frontend'] = f"http://127.0.0.1:{_puerto('FRONTEND_PORT', valores['FRONTEND_PORT'])}"
    if 'BACKEND_PORT' in valores:
        base = Config()
        puerto = _puerto('BACKEND_PORT', valores['BACKEND_PORT'])
        cambios['backends'] = (f'http://127.0.0.1:{puerto}', base.backends[1])
    return Config(**cambios)

import type { OrdenImpresion } from './tipos.ts';

export interface ApiBackend {
  listarPendientes(): Promise<OrdenImpresion[]>;
  marcarEnviado(id: number): Promise<void>;
  marcarError(id: number, motivo: string): Promise<void>;
}

export interface OpcionesApi {
  baseUrl: string;
  /** Con usuario: login + JWT. Sin usuario: `clave` va como X-Agente-Clave en cada llamada (sin sesión). */
  usuario?: string;
  clave: string;
  fetch?: typeof fetch;
  /** Tope de cada llamada HTTP (por defecto 10 s). */
  timeoutMs?: number;
  /** Reloj inyectable (pruebas). */
  ahora?: () => number;
}

const MOTIVO_MAX = 500; // límite de ErrorImpresionRequest
// El backend limita los logins por IP (5/min, incluidos los correctos): tras un login fallido
// se espera 30 s, 60 s, 120 s... hasta 5 min antes de volver a intentarlo.
const ESPERA_LOGIN_INICIAL_MS = 30_000;
const ESPERA_LOGIN_MAX_MS = 300_000;

/**
 * Cliente del backend. Con `usuario` inicia sesión y renueva el token ante 401 (dura 1 h). Sin `usuario` se identifica
 * con la clave de agente en el encabezado X-Agente-Clave: no hay login, token ni vencimiento.
 */
export function crearApi(op: OpcionesApi): ApiBackend {
  const http = op.fetch ?? fetch;
  const timeoutMs = op.timeoutMs ?? 10_000;
  const ahora = op.ahora ?? Date.now;
  let token: string | null = null;
  let fallosLogin = 0;
  let loginBloqueadoHasta = 0;
  let ultimoMotivoLogin = '';

  async function login(): Promise<void> {
    const faltaMs = loginBloqueadoHasta - ahora();
    if (faltaMs > 0) {
      // Sin llamada al backend: no consume intentos del limitador ni bloquea el apagado del agente.
      throw new Error(`${ultimoMotivoLogin}; login en espera, se reintenta en ${Math.ceil(faltaMs / 1000)} s`);
    }
    const r = await http(`${op.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: op.usuario, password: op.clave }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) {
      const espera = Math.min(ESPERA_LOGIN_INICIAL_MS * 2 ** fallosLogin, ESPERA_LOGIN_MAX_MS);
      fallosLogin++;
      loginBloqueadoHasta = ahora() + espera;
      const segundos = Math.round(espera / 1000);
      ultimoMotivoLogin =
        r.status === 429
          ? 'el servidor limita los intentos de inicio de sesión'
          : `Login rechazado (HTTP ${r.status}): revise AGENTE_USUARIO y AGENTE_CLAVE`;
      throw new Error(`${ultimoMotivoLogin}; se reintenta en ${segundos} s`);
    }
    token = ((await r.json()) as { accessToken: string }).accessToken;
    fallosLogin = 0;
    loginBloqueadoHasta = 0;
  }

  async function llamarConClave(metodo: string, ruta: string, cuerpo?: unknown): Promise<Response> {
    const r = await http(`${op.baseUrl}${ruta}`, {
      method: metodo,
      headers: {
        'X-Agente-Clave': op.clave,
        ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (r.status === 401 || r.status === 403) {
      throw new Error(
        `Clave de agente rechazada (HTTP ${r.status}): AGENTE_CLAVE debe ser igual a AGENTE_IMPRESION_CLAVE del backend`);
    }
    if (!r.ok) throw new Error(`${metodo} ${ruta} respondió HTTP ${r.status}`);
    return r;
  }

  async function llamar(metodo: string, ruta: string, cuerpo?: unknown): Promise<Response> {
    if (!op.usuario) return llamarConClave(metodo, ruta, cuerpo);
    const enviar = () =>
      http(`${op.baseUrl}${ruta}`, {
        method: metodo,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
    if (!token) await login();
    let r = await enviar();
    if (r.status === 401) {
      await login();
      r = await enviar();
    }
    if (!r.ok) throw new Error(`${metodo} ${ruta} respondió HTTP ${r.status}`);
    return r;
  }

  return {
    async listarPendientes() {
      return (await (await llamar('GET', '/api/v1/comandas/impresion/pendientes')).json()) as OrdenImpresion[];
    },
    async marcarEnviado(id) {
      await llamar('POST', `/api/v1/comandas/impresion/${id}/enviado`);
    },
    async marcarError(id, motivo) {
      await llamar('POST', `/api/v1/comandas/impresion/${id}/error`, { motivo: motivo.slice(0, MOTIVO_MAX) });
    },
  };
}

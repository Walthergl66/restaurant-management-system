import type { OrdenImpresion } from './tipos.ts';

export interface ApiBackend {
  listarPendientes(): Promise<OrdenImpresion[]>;
  marcarEnviado(id: number): Promise<void>;
  marcarError(id: number, motivo: string): Promise<void>;
}

export interface OpcionesApi {
  baseUrl: string;
  usuario: string;
  clave: string;
  fetch?: typeof fetch;
  /** Tope de cada llamada HTTP (por defecto 10 s). */
  timeoutMs?: number;
}

const MOTIVO_MAX = 500; // límite de ErrorImpresionRequest

/** Cliente del backend con login propio y re-login automático ante 401 (el token dura 1 h). */
export function crearApi(op: OpcionesApi): ApiBackend {
  const http = op.fetch ?? fetch;
  const timeoutMs = op.timeoutMs ?? 10_000;
  let token: string | null = null;

  async function login(): Promise<void> {
    const r = await http(`${op.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: op.usuario, password: op.clave }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) throw new Error(`Login rechazado (HTTP ${r.status}): revise AGENTE_USUARIO y AGENTE_CLAVE`);
    token = ((await r.json()) as { accessToken: string }).accessToken;
  }

  async function llamar(metodo: string, ruta: string, cuerpo?: unknown): Promise<Response> {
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

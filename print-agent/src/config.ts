/** Destino físico de un área: impresora de Windows (RAW) o puerto serie. */
export interface DestinoImpresora {
  tipo: 'usb' | 'com';
  valor: string;
}

export interface Config {
  backendUrl: string;
  usuario: string;
  clave: string;
  sondeoMs: number;
  reintentoMs: number;
  /** Tope de cada llamada HTTP al backend. */
  httpTimeoutMs: number;
  /** Tope de cada impresión (proceso PowerShell o puerto COM). */
  impresionTimeoutMs: number;
  /** Clave = areaNombre tal como llega del backend. */
  areas: Record<string, DestinoImpresora>;
}

function requerida(env: NodeJS.ProcessEnv, nombre: string): string {
  const valor = env[nombre]?.trim();
  if (!valor) throw new Error(`Falta la variable ${nombre} en el .env`);
  return valor;
}

function entero(env: NodeJS.ProcessEnv, nombre: string, defecto: number): number {
  const texto = env[nombre]?.trim();
  if (!texto) return defecto;
  const n = Number(texto);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`${nombre} debe ser un entero positivo`);
  return n;
}

export function leerConfig(env: NodeJS.ProcessEnv = process.env): Config {
  let areas: unknown;
  try {
    areas = JSON.parse(requerida(env, 'AREAS'));
  } catch (e) {
    if (e instanceof SyntaxError) throw new Error('AREAS no es un JSON válido');
    throw e;
  }
  if (typeof areas !== 'object' || areas === null || Array.isArray(areas)) {
    throw new Error('AREAS debe ser un objeto { "<área>": { "tipo": "usb"|"com", "valor": "..." } }');
  }
  for (const [area, d] of Object.entries(areas)) {
    const destino = d as Partial<DestinoImpresora>;
    if ((destino.tipo !== 'usb' && destino.tipo !== 'com') || !destino.valor) {
      throw new Error(`AREAS["${area}"] necesita tipo "usb" o "com" y un valor`);
    }
  }
  return {
    backendUrl: requerida(env, 'BACKEND_URL').replace(/\/+$/, ''),
    usuario: requerida(env, 'AGENTE_USUARIO'),
    clave: requerida(env, 'AGENTE_CLAVE'),
    sondeoMs: entero(env, 'SONDEO_MS', 3000),
    reintentoMs: entero(env, 'REINTENTO_MS', 5000),
    httpTimeoutMs: entero(env, 'HTTP_TIMEOUT_MS', 10000),
    impresionTimeoutMs: entero(env, 'IMPRESION_TIMEOUT_MS', 15000),
    areas: areas as Record<string, DestinoImpresora>,
  };
}

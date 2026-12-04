/** Destino físico de un área: impresora de Windows (RAW) o puerto serie. */
export interface DestinoImpresora {
  tipo: 'usb' | 'com';
  valor: string;
}

export interface Config {
  backendUrl: string;
  /** Cuenta del agente. Opcional: sin ella, `clave` se usa como clave de agente (X-Agente-Clave), sin iniciar sesión. */
  usuario?: string;
  /** Contraseña de `usuario`, o la clave de agente si no hay usuario. */
  clave: string;
  sondeoMs: number;
  reintentoMs: number;
  /** Tope de cada llamada HTTP al backend. */
  httpTimeoutMs: number;
  /** Tope de cada impresión (proceso PowerShell o puerto COM). */
  impresionTimeoutMs: number;
  /** Excepciones por área. Clave = areaNombre tal como llega del backend. Puede estar vacío. */
  areas: Record<string, DestinoImpresora>;
  /** Impresora general: recibe toda área sin entrada propia en `areas`. */
  impresoraPorDefecto?: DestinoImpresora;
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

function json(env: NodeJS.ProcessEnv, nombre: string): unknown {
  const texto = env[nombre]?.trim();
  if (!texto) return undefined;
  try {
    return JSON.parse(texto);
  } catch {
    throw new Error(`${nombre} no es un JSON válido`);
  }
}

function destino(d: unknown, etiqueta: string): DestinoImpresora {
  const x = (typeof d === 'object' && d !== null ? d : {}) as Partial<DestinoImpresora>;
  if ((x.tipo !== 'usb' && x.tipo !== 'com') || !x.valor) {
    throw new Error(`${etiqueta} necesita tipo "usb" o "com" y un valor`);
  }
  return { tipo: x.tipo, valor: x.valor };
}

export function leerConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const rawAreas = json(env, 'AREAS');
  if (rawAreas !== undefined && (typeof rawAreas !== 'object' || rawAreas === null || Array.isArray(rawAreas))) {
    throw new Error('AREAS debe ser un objeto { "<área>": { "tipo": "usb"|"com", "valor": "..." } }');
  }
  const areas = Object.fromEntries(
    Object.entries(rawAreas ?? {}).map(([area, d]) => [area, destino(d, `AREAS["${area}"]`)]),
  );
  const rawGeneral = json(env, 'IMPRESORA_POR_DEFECTO');
  const impresoraPorDefecto = rawGeneral === undefined ? undefined : destino(rawGeneral, 'IMPRESORA_POR_DEFECTO');
  if (!impresoraPorDefecto && Object.keys(areas).length === 0) {
    throw new Error('Falta IMPRESORA_POR_DEFECTO (o al menos un área en AREAS) en el .env');
  }
  return {
    backendUrl: requerida(env, 'BACKEND_URL').replace(/\/+$/, ''),
    usuario: env.AGENTE_USUARIO?.trim() || undefined,
    clave: requerida(env, 'AGENTE_CLAVE'),
    sondeoMs: entero(env, 'SONDEO_MS', 3000),
    reintentoMs: entero(env, 'REINTENTO_MS', 5000),
    httpTimeoutMs: entero(env, 'HTTP_TIMEOUT_MS', 10000),
    impresionTimeoutMs: entero(env, 'IMPRESION_TIMEOUT_MS', 15000),
    areas,
    impresoraPorDefecto,
  };
}

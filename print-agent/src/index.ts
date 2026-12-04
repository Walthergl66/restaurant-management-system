import { leerConfig, type Config } from './config.ts';
import { crearApi } from './api.ts';
import { crearImpresoras } from './printers.ts';
import { crearAgente } from './agente.ts';

function log(mensaje: string): void {
  console.log(`[${new Date().toLocaleString('es-EC', { hour12: false })}] ${mensaje}`);
}

let config: Config;
try {
  try {
    process.loadEnvFile('.env'); // se lee del directorio desde el que se ejecuta el agente
  } catch {
    // sin .env: se usan las variables de entorno del sistema
  }
  config = leerConfig();
} catch (e) {
  log(`Configuración inválida: ${e instanceof Error ? e.message : e}`);
  process.exit(1);
}

const agente = crearAgente({
  api: crearApi({ baseUrl: config.backendUrl, usuario: config.usuario, clave: config.clave, timeoutMs: config.httpTimeoutMs }),
  impresoras: crearImpresoras(config.areas, config.impresionTimeoutMs, log),
  impresoraPorDefecto: config.impresoraPorDefecto
    ? crearImpresoras({ general: config.impresoraPorDefecto }, config.impresionTimeoutMs, log).general
    : undefined,
  reintentoMs: config.reintentoMs,
  impresionTimeoutMs: config.impresionTimeoutMs,
  log,
});

let detenido = false;
let temporizador: NodeJS.Timeout | undefined;
let cicloActual: Promise<void> = Promise.resolve();

// setTimeout encadenado: el siguiente ciclo se programa al terminar el anterior, nunca se solapan.
function correrCiclo(): void {
  cicloActual = agente
    .ciclo()
    .catch((e) => log(`Error inesperado: ${e}`))
    .finally(() => {
      if (!detenido) temporizador = setTimeout(correrCiclo, config.sondeoMs);
    });
}

async function apagar(): Promise<void> {
  if (detenido) return;
  detenido = true;
  clearTimeout(temporizador);
  log('Apagando el agente...');
  await cicloActual; // deja terminar la impresión en curso
  process.exit(0);
}
process.on('SIGINT', apagar);
process.on('SIGTERM', apagar);

log(`Agente de impresión iniciado (backend ${config.backendUrl}, áreas: ${Object.keys(config.areas).join(', ')})`);
correrCiclo();

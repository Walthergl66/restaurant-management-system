import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearAgente, type ApiBackend } from './agente.ts';
import { crearApi } from './api.ts';
import type { Impresora } from './printers.ts';
import type { OrdenImpresion } from './tipos.ts';

function orden(id: number, cambios: Partial<OrdenImpresion> = {}): OrdenImpresion {
  return {
    id,
    pedidoCodigo: `P-${id}`,
    numeroComanda: id,
    areaId: 1,
    areaNombre: 'Cocina',
    evento: 'comanda.impresion',
    intentos: 0,
    creadaAt: `2026-12-01T18:3${id}:00Z`,
    tipo: 'ORDEN',
    canal: 'SALON',
    mesaNumero: 5,
    reimpresion: false,
    lineas: [{ productoId: 1, nombreProducto: 'Hamburguesa', cantidad: 1, orden: 1 }],
    ...cambios,
  };
}

/** Backend simulado: una cola de pendientes y el registro de confirmaciones. */
function backendSimulado(pendientes: OrdenImpresion[]) {
  const enviados: number[] = [];
  const errores: { id: number; motivo: string }[] = [];
  const api: ApiBackend = {
    async listarPendientes() {
      return pendientes.filter((o) => !enviados.includes(o.id));
    },
    async marcarEnviado(id) {
      enviados.push(id);
    },
    async marcarError(id, motivo) {
      errores.push({ id, motivo });
    },
  };
  return { api, enviados, errores };
}

function impresoraSimulada(fallos: number[] = []) {
  const impresiones: Uint8Array[] = [];
  let llamadas = 0;
  const impresora: Impresora = {
    async imprimir(bytes) {
      llamadas++;
      if (fallos.includes(llamadas)) throw new Error('impresora sin papel');
      impresiones.push(bytes);
    },
  };
  return { impresora, impresiones };
}

const silencio = () => {};

test('imprimeYConfirmaCadaOrden', async () => {
  const { api, enviados } = backendSimulado([orden(1), orden(2)]);
  const { impresora, impresiones } = impresoraSimulada();
  const agente = crearAgente({ api, impresoras: { Cocina: impresora }, reintentoMs: 5000, log: silencio });
  await agente.ciclo();
  assert.equal(impresiones.length, 2);
  assert.deepEqual(enviados, [1, 2]);
});

test('unaFallaReportaElErrorYNoDetieneLasDemas', async () => {
  const { api, enviados, errores } = backendSimulado([orden(1), orden(2)]);
  const { impresora, impresiones } = impresoraSimulada([1]);
  const agente = crearAgente({ api, impresoras: { Cocina: impresora }, reintentoMs: 5000, log: silencio });
  await agente.ciclo();
  assert.equal(errores.length, 1);
  assert.equal(errores[0].id, 1);
  assert.match(errores[0].motivo, /sin papel/);
  assert.deepEqual(enviados, [2]);
  assert.equal(impresiones.length, 1);
});

test('unAreaSinImpresoraReportaError', async () => {
  const { api, enviados, errores } = backendSimulado([orden(1, { areaNombre: 'Barra' })]);
  const { impresora, impresiones } = impresoraSimulada();
  const agente = crearAgente({ api, impresoras: { Cocina: impresora }, reintentoMs: 5000, log: silencio });
  await agente.ciclo();
  assert.equal(errores.length, 1);
  assert.match(errores[0].motivo, /Barra/);
  assert.equal(enviados.length, 0);
  assert.equal(impresiones.length, 0);
});

test('lasFallidasEsperanAntesDeReintentar', async () => {
  const { api, enviados, errores } = backendSimulado([orden(1)]);
  const { impresora, impresiones } = impresoraSimulada([1]);
  let ahora = 1_000;
  const agente = crearAgente({
    api, impresoras: { Cocina: impresora }, reintentoMs: 5000, ahora: () => ahora, log: silencio,
  });
  await agente.ciclo(); // falla
  ahora += 4_999;
  await agente.ciclo(); // aún en espera: ni se intenta ni se reporta de nuevo
  assert.equal(errores.length, 1);
  assert.equal(impresiones.length, 0);
  ahora += 1;
  await agente.ciclo(); // cumplió la espera: se reintenta y se imprime
  assert.equal(impresiones.length, 1);
  assert.deepEqual(enviados, [1]);
});

test('unTokenVencidoVuelveAIniciarSesion', async () => {
  const llamadas: string[] = [];
  let tokenValido = 'token-1';
  let logins = 0;
  const respuestaJson = (estado: number, cuerpo: unknown) =>
    new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'content-type': 'application/json' } });
  const fetchSimulado: typeof fetch = async (url, init) => {
    const ruta = new URL(String(url)).pathname;
    llamadas.push(`${init?.method ?? 'GET'} ${ruta}`);
    if (ruta === '/api/v1/auth/login') {
      logins++;
      return respuestaJson(200, { accessToken: `token-${logins}`, expiresInSeconds: 3600 });
    }
    const auth = (init?.headers as Record<string, string>).Authorization;
    if (auth !== `Bearer ${tokenValido}`) return respuestaJson(401, {});
    return respuestaJson(200, [orden(1)]);
  };
  const api = crearApi({ baseUrl: 'http://backend', usuario: 'u', clave: 'c', fetch: fetchSimulado });
  assert.equal((await api.listarPendientes()).length, 1);
  tokenValido = 'token-2'; // el token de la sesión anterior venció
  const ordenes = await api.listarPendientes();
  assert.equal(ordenes.length, 1);
  assert.equal(ordenes[0].id, 1);
  assert.equal(logins, 2);
  assert.equal(llamadas.filter((l) => l.endsWith('/pendientes')).length, 3);
});

test('elBackendCaidoNoCierraElAgente', async () => {
  let caido = true;
  const { api: apiBuena, enviados } = backendSimulado([orden(1)]);
  const api: ApiBackend = {
    ...apiBuena,
    async listarPendientes() {
      if (caido) throw new Error('ECONNREFUSED');
      return apiBuena.listarPendientes();
    },
  };
  const { impresora } = impresoraSimulada();
  const registros: string[] = [];
  const agente = crearAgente({
    api, impresoras: { Cocina: impresora }, reintentoMs: 5000, log: (m) => registros.push(m),
  });
  await agente.ciclo(); // no lanza
  assert.ok(registros.some((m) => m.includes('ECONNREFUSED')));
  caido = false;
  await agente.ciclo();
  assert.deepEqual(enviados, [1]);
});

test('unaImpresoraColgadaNoBloqueaElCicloYSeReportaComoError', async () => {
  const { api, enviados, errores } = backendSimulado([orden(1), orden(2)]);
  let llamadas = 0;
  const impresora: Impresora = {
    imprimir() {
      llamadas++;
      if (llamadas === 1) return new Promise<void>(() => {}); // nunca resuelve
      return Promise.resolve();
    },
  };
  const agente = crearAgente({
    api, impresoras: { Cocina: impresora }, reintentoMs: 5000, impresionTimeoutMs: 30, log: silencio,
  });
  await agente.ciclo();
  assert.equal(errores.length, 1);
  assert.equal(errores[0].id, 1);
  assert.match(errores[0].motivo, /no respondió/);
  assert.deepEqual(enviados, [2]);
});

test('unFetchColgadoProduceTimeoutYElSiguienteCicloContinua', async () => {
  let cuelga = true;
  const fetchSimulado: typeof fetch = (url, init) => {
    if (cuelga) {
      return new Promise<Response>((_, rechazar) =>
        init!.signal!.addEventListener('abort', () => rechazar(init!.signal!.reason)));
    }
    const ruta = new URL(String(url)).pathname;
    const cuerpo = ruta.endsWith('/login') ? { accessToken: 't' } : [orden(1)];
    return Promise.resolve(new Response(JSON.stringify(cuerpo), { status: 200 }));
  };
  const api = crearApi({ baseUrl: 'http://backend', usuario: 'u', clave: 'c', fetch: fetchSimulado, timeoutMs: 30 });
  const { impresora, impresiones } = impresoraSimulada();
  const registros: string[] = [];
  const agente = crearAgente({
    api: { ...api, marcarEnviado: async () => {} },
    impresoras: { Cocina: impresora }, reintentoMs: 5000, log: (m) => registros.push(m),
  });
  await agente.ciclo(); // el fetch cuelga: debe terminar por timeout, sin lanzar
  assert.ok(registros.some((m) => m.includes('No se pudo consultar el backend')));
  cuelga = false;
  await agente.ciclo();
  assert.equal(impresiones.length, 1);
});

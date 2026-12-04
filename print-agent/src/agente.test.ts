import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearAgente, describirOrden, type ApiBackend } from './agente.ts';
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

function fetchLogin(estados: number[]) {
  const logins: number[] = [];
  const fetchSimulado: typeof fetch = async (url) => {
    const ruta = new URL(String(url)).pathname;
    if (ruta === '/api/v1/auth/login') {
      const estado = estados[Math.min(logins.length, estados.length - 1)];
      logins.push(estado);
      return new Response(JSON.stringify(estado === 200 ? { accessToken: 't' } : {}), { status: estado });
    }
    return new Response('[]', { status: 200 });
  };
  return { fetchSimulado, logins };
}

test('unLoginFallidoNoSeReintentaAntesDeLaEspera', async () => {
  const { fetchSimulado, logins } = fetchLogin([401]);
  let reloj = 0;
  const api = crearApi({ baseUrl: 'http://b', usuario: 'u', clave: 'c', fetch: fetchSimulado, ahora: () => reloj });
  await assert.rejects(api.listarPendientes(), /Login rechazado \(HTTP 401\).*se reintenta en 30 s/);
  for (let i = 0; i < 5; i++) {
    reloj += 5000;
    await assert.rejects(api.listarPendientes(), /login en espera/);
  }
  assert.equal(logins.length, 1);
  reloj = 30_000;
  await assert.rejects(api.listarPendientes());
  assert.equal(logins.length, 2);
});

test('laEsperaDelLoginCreceYTieneTope', async () => {
  const { fetchSimulado } = fetchLogin([401]);
  let reloj = 0;
  const api = crearApi({ baseUrl: 'http://b', usuario: 'u', clave: 'c', fetch: fetchSimulado, ahora: () => reloj });
  const esperas: number[] = [];
  for (let i = 0; i < 7; i++) {
    const e = await api.listarPendientes().catch((x: Error) => x.message);
    esperas.push(Number(/se reintenta en (\d+) s$/.exec(e as string)![1]));
    reloj += esperas[i] * 1000;
  }
  assert.deepEqual(esperas, [30, 60, 120, 240, 300, 300, 300]);
});

test('trasUnLoginCorrectoLaEsperaSeReinicia', async () => {
  const { fetchSimulado, logins } = fetchLogin([401, 401, 200, 401]);
  let reloj = 0;
  const api = crearApi({ baseUrl: 'http://b', usuario: 'u', clave: 'c', fetch: fetchSimulado, ahora: () => reloj });
  await assert.rejects(api.listarPendientes()); // espera 30 s
  reloj += 30_000;
  await assert.rejects(api.listarPendientes()); // espera 60 s
  reloj += 60_000;
  assert.deepEqual(await api.listarPendientes(), []); // login correcto
  assert.deepEqual(await api.listarPendientes(), []); // reutiliza el token: sin otro login
  assert.equal(logins.length, 3);
});

test('el429TieneMensajePropioDistintoDeCredencialesRechazadas', async () => {
  const { fetchSimulado } = fetchLogin([429]);
  const api = crearApi({ baseUrl: 'http://b', usuario: 'u', clave: 'c', fetch: fetchSimulado, ahora: () => 0 });
  await assert.rejects(api.listarPendientes(), (e: Error) => {
    assert.match(e.message, /limita los intentos de inicio de sesión; se reintenta en 30 s/);
    assert.doesNotMatch(e.message, /AGENTE_CLAVE/);
    return true;
  });
});

test('unAreaSinEntradaSaleXLaImpresoraPorDefecto', async () => {
  const { api, enviados, errores } = backendSimulado([orden(1, { areaNombre: 'Bar' })]);
  const { impresora, impresiones } = impresoraSimulada();
  const agente = crearAgente({ api, impresoras: {}, impresoraPorDefecto: impresora, reintentoMs: 5000, log: silencio });
  await agente.ciclo();
  assert.equal(impresiones.length, 1);
  assert.deepEqual(enviados, [1]);
  assert.deepEqual(errores, []);
});

test('unaEntradaDeAreasGanaSobreLaImpresoraPorDefecto', async () => {
  const { api } = backendSimulado([orden(1, { areaNombre: 'Cocina' })]);
  const propia = impresoraSimulada();
  const general = impresoraSimulada();
  const agente = crearAgente({
    api, impresoras: { Cocina: propia.impresora }, impresoraPorDefecto: general.impresora, reintentoMs: 5000, log: silencio,
  });
  await agente.ciclo();
  assert.equal(propia.impresiones.length, 1);
  assert.equal(general.impresiones.length, 0);
});

test('sinImpresoraDelAreaNiPorDefectoReportaError', async () => {
  const { api, errores } = backendSimulado([orden(1, { areaNombre: 'Bar' })]);
  const agente = crearAgente({ api, impresoras: {}, reintentoMs: 5000, log: silencio });
  await agente.ciclo();
  assert.match(errores[0].motivo, /No hay impresora configurada para el área "Bar"/);
});


test('elLogDistingueNuevaReimpresionYCancelacionConSuDestino', () => {
  assert.equal(
    describirOrden(orden(28, { pedidoCodigo: 'MOB-MX8NVKVWVGV85G', numeroComanda: 6, areaNombre: 'Área de Cocina', mesaNumero: 3 })),
    'NUEVA · comanda #6 · Área de Cocina · Mesa 3 · pedido VGV85G',
  );
  assert.match(describirOrden(orden(1, { reimpresion: true })), /^REIMPRESIÓN · comanda #1/);
  assert.match(describirOrden(orden(1, { tipo: 'CANCELACION' })), /^CANCELACIÓN · comanda #1/);
  assert.match(describirOrden(orden(1, { canal: 'APP', entrega: 'DOMICILIO', mesaNumero: undefined })), /· Domicilio ·/);
  assert.match(describirOrden(orden(1, { canal: 'APP', entrega: 'RETIRAR', mesaNumero: undefined })), /· Retiro ·/);
  assert.match(describirOrden(orden(1, { tipo: undefined, canal: undefined, mesaNumero: undefined })), /^SIN DETALLE · comanda #1/);
});

test('elLogDeImpresionIncluyeElTipoDeOrden', async () => {
  const { api } = backendSimulado([orden(7, { reimpresion: true })]);
  const { impresora } = impresoraSimulada();
  const registros: string[] = [];
  await crearAgente({ api, impresoras: { Cocina: impresora }, reintentoMs: 5000, log: (m) => registros.push(m) }).ciclo();
  assert.ok(registros.some((m) => m.startsWith('Orden 7 impresa: REIMPRESIÓN')), registros.join('|'));
});

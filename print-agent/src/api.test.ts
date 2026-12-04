import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearApi } from './api.ts';

/** fetch simulado que registra cada llamada (url, método y encabezados). */
function fetchRegistrado(estado: number, cuerpo: unknown = []) {
  const llamadas: { url: string; metodo: string; encabezados: Record<string, string> }[] = [];
  const fetchSimulado: typeof fetch = async (url, init) => {
    llamadas.push({
      url: String(url),
      metodo: String(init?.method ?? 'GET'),
      encabezados: (init?.headers ?? {}) as Record<string, string>,
    });
    return new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } });
  };
  return { fetchSimulado, llamadas };
}

test('modoClave: manda X-Agente-Clave en cada llamada y nunca inicia sesion', async () => {
  const { fetchSimulado, llamadas } = fetchRegistrado(200);
  const api = crearApi({ baseUrl: 'http://b', clave: 'k'.repeat(40), fetch: fetchSimulado });
  await api.listarPendientes();
  await api.marcarEnviado(7);
  await api.marcarError(8, 'sin papel');
  assert.equal(llamadas.length, 3);
  for (const l of llamadas) {
    assert.equal(l.encabezados['X-Agente-Clave'], 'k'.repeat(40));
    assert.equal(l.encabezados.Authorization, undefined);
    assert.ok(!l.url.includes('/auth/login'));
  }
  assert.deepEqual(llamadas.map((l) => `${l.metodo} ${l.url}`), [
    'GET http://b/api/v1/comandas/impresion/pendientes',
    'POST http://b/api/v1/comandas/impresion/7/enviado',
    'POST http://b/api/v1/comandas/impresion/8/error',
  ]);
});

test('modoClave: un 401 se reporta como clave rechazada, sin login ni reintento', async () => {
  const { fetchSimulado, llamadas } = fetchRegistrado(401, {});
  const api = crearApi({ baseUrl: 'http://b', clave: 'k'.repeat(40), fetch: fetchSimulado });
  await assert.rejects(api.listarPendientes(), (e: Error) => {
    assert.match(e.message, /Clave de agente rechazada \(HTTP 401\)/);
    assert.match(e.message, /AGENTE_CLAVE/);
    assert.ok(!e.message.includes('k'.repeat(40)), 'el mensaje no debe contener la clave');
    return true;
  });
  assert.equal(llamadas.length, 1);
});

test('modoUsuario: con AGENTE_USUARIO sigue iniciando sesion (compatibilidad)', async () => {
  const llamadas: string[] = [];
  const fetchSimulado: typeof fetch = async (url) => {
    llamadas.push(String(url));
    const cuerpo = String(url).endsWith('/auth/login') ? { accessToken: 't' } : [];
    return new Response(JSON.stringify(cuerpo), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const api = crearApi({ baseUrl: 'http://b', usuario: 'u', clave: 'c', fetch: fetchSimulado });
  await api.listarPendientes();
  assert.ok(llamadas[0].endsWith('/api/v1/auth/login'));
});

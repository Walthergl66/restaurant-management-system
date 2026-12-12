import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const codigo = ts.transpileModule(readFileSync(new URL('./cobertura.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { mensajeCobertura, puedeConfirmarPunto, formatearKm } = await import(
  `data:text/javascript;base64,${Buffer.from(codigo).toString('base64')}`
);

test('los kilómetros se muestran con coma y un decimal', () => {
  assert.equal(formatearKm(2.34), '2,3 km');
  assert.equal(formatearKm(0), '0,0 km');
  assert.equal(formatearKm(12), '12,0 km');
});

const punto = (extra) => ({ available: true, reason: 'WITHIN_COVERAGE', message: '', dentro: true, distanciaKm: null, radioKm: null, ...extra });

test('dentro de la zona: "Entregamos aquí" con la distancia', () => {
  assert.deepEqual(mensajeCobertura(punto({ distanciaKm: 2.34, radioKm: 5 })), {
    tipo: 'dentro',
    texto: 'Entregamos aquí · 2,3 km',
  });
  assert.deepEqual(mensajeCobertura(punto()), { tipo: 'dentro', texto: 'Entregamos aquí' });
});

test('fuera de la zona: avisa el máximo', () => {
  assert.deepEqual(
    mensajeCobertura(punto({ available: false, reason: 'OUTSIDE_COVERAGE', dentro: false, distanciaKm: 11.1, radioKm: 5 })),
    { tipo: 'fuera', texto: 'Fuera de la zona de entrega (máximo 5,0 km)' },
  );
});

test('motivos del backend sin zona utilizable se explican al cliente', () => {
  const sin = (reason, message = '') => punto({ available: false, reason, dentro: false, message });
  assert.equal(mensajeCobertura(sin('DELIVERY_DISABLED')).tipo, 'fuera');
  assert.equal(mensajeCobertura(sin('COVERAGE_NOT_CONFIGURED')).tipo, 'fuera');
  assert.equal(mensajeCobertura(sin('INVALID_LOCATION')).tipo, 'info');
  assert.equal(mensajeCobertura(sin('OTRO', 'Mensaje del servidor')).texto, 'Mensaje del servidor');
});

test('sin respuesta no hay mensaje y mientras carga se informa la verificación', () => {
  assert.equal(mensajeCobertura(null), null);
  assert.deepEqual(mensajeCobertura(null, true), { tipo: 'info', texto: 'Verificando cobertura…' });
});

test('solo se puede confirmar un punto que el backend declaró disponible', () => {
  assert.equal(puedeConfirmarPunto(null), false);
  assert.equal(puedeConfirmarPunto(punto({ distanciaKm: 1, radioKm: 5 })), true);
  assert.equal(puedeConfirmarPunto(punto({ available: false, reason: 'OUTSIDE_COVERAGE', dentro: false })), false);
});

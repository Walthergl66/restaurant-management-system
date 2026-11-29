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

test('dentro de la zona: "Entregamos aquí" con la distancia', () => {
  assert.deepEqual(mensajeCobertura({ dentro: true, distanciaKm: 2.34, radioKm: 5 }), {
    tipo: 'dentro',
    texto: 'Entregamos aquí · 2,3 km',
  });
});

test('fuera de la zona: avisa el máximo', () => {
  assert.deepEqual(mensajeCobertura({ dentro: false, distanciaKm: 11.1, radioKm: 5 }), {
    tipo: 'fuera',
    texto: 'Fuera de la zona de entrega (máximo 5,0 km)',
  });
});

test('sin zona configurada o sin respuesta no se muestra ningún mensaje', () => {
  assert.equal(mensajeCobertura(null), null);
  assert.equal(mensajeCobertura({ dentro: true }), null);
  assert.equal(mensajeCobertura({ dentro: true, distanciaKm: null, radioKm: null }), null);
});

test('solo se bloquea confirmar un punto cuando el backend dijo que está fuera', () => {
  assert.equal(puedeConfirmarPunto(null), true);
  assert.equal(puedeConfirmarPunto({ dentro: true, distanciaKm: 1, radioKm: 5 }), true);
  assert.equal(puedeConfirmarPunto({ dentro: false, distanciaKm: 9, radioKm: 5 }), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const codigo = ts.transpileModule(readFileSync(new URL('./pago.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { opcionesDePago } = await import(`data:text/javascript;base64,${Buffer.from(codigo).toString('base64')}`);

const resumen = opciones => opciones.map(o => `${o.metodo}:${o.habilitado}`);

test('hoy se ofrece efectivo y transferencia; la tarjeta aparece como "Próximamente"', () => {
  const opciones = opcionesDePago(['EFECTIVO', 'TRANSFERENCIA']);
  assert.deepEqual(resumen(opciones), ['EFECTIVO:true', 'TRANSFERENCIA:true', 'TARJETA:false']);
  assert.equal(opciones.find(o => o.metodo === 'TARJETA').nota, 'Próximamente');
  assert.equal(opciones.find(o => o.metodo === 'EFECTIVO').nota, undefined);
});

test('al habilitar la tarjeta en el backend deja de ser "Próximamente"', () => {
  const opciones = opcionesDePago(['EFECTIVO', 'TRANSFERENCIA', 'TARJETA']);
  assert.deepEqual(resumen(opciones), ['EFECTIVO:true', 'TRANSFERENCIA:true', 'TARJETA:true']);
});

test('mientras no se conocen las condiciones solo se ofrece el efectivo', () => {
  assert.deepEqual(resumen(opcionesDePago(null)), ['EFECTIVO:true', 'TRANSFERENCIA:false', 'TARJETA:false']);
  assert.deepEqual(resumen(opcionesDePago(undefined)), ['EFECTIVO:true', 'TRANSFERENCIA:false', 'TARJETA:false']);
});

test('ignora mayúsculas y métodos que la app no conoce', () => {
  assert.deepEqual(resumen(opcionesDePago(['efectivo', 'CHEQUE'])), ['EFECTIVO:true', 'TRANSFERENCIA:false', 'TARJETA:false']);
});

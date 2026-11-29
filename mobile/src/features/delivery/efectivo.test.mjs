import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const { outputText } = ts.transpileModule(readFileSync(new URL('./efectivo.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { dinero, textoACobrar, totalPorRendir } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('el dinero se muestra con dos decimales', () => {
  assert.equal(dinero(14), '$14.00');
  assert.equal(dinero(13.5), '$13.50');
  assert.equal(dinero(0), '$0.00');
});

test('"Cobra" aparece solo cuando hay un importe a cobrar al cliente', () => {
  assert.equal(textoACobrar(14), 'Cobra $14.00 en efectivo');
  assert.equal(textoACobrar(0), null);
  assert.equal(textoACobrar(null), null);
  assert.equal(textoACobrar(undefined), null);
});

test('el total por rendir suma los cobros y tolera la lista ausente', () => {
  assert.equal(totalPorRendir({ cobradoPor: 'rep', total: 14.75, cobros: [] }), 14.75);
  assert.equal(totalPorRendir(null), 0);
  assert.equal(totalPorRendir(undefined), 0);
});

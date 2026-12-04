import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const codigo = ts.transpileModule(readFileSync(new URL('./acceso.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { esRepartidorNoHabilitado, esRepartidorSuspendido, avisoNoHabilitado } = await import(
  `data:text/javascript;base64,${Buffer.from(codigo).toString('base64')}`
);

test('un 403 significa que el usuario no figura como repartidor', () => {
  assert.equal(esRepartidorNoHabilitado(403), true);
});

test('un 422 que dice "no está habilitado" significa pendiente o suspendido', () => {
  assert.equal(esRepartidorNoHabilitado(422, 'El repartidor no está habilitado para operar'), true);
});

test('otros errores no son falta de habilitación', () => {
  assert.equal(esRepartidorNoHabilitado(422, 'PIN incorrecto. Te quedan 4 intentos'), false);
  assert.equal(esRepartidorNoHabilitado(422), false);
  assert.equal(esRepartidorNoHabilitado(401, 'habilitado'), false);
  assert.equal(esRepartidorNoHabilitado(500, 'El repartidor no está habilitado'), false);
  assert.equal(esRepartidorNoHabilitado(0), false);
});

test('distingue la cuenta suspendida de la pendiente', () => {
  assert.equal(esRepartidorSuspendido('El repartidor no está habilitado para operar: su cuenta está suspendida'), true);
  assert.equal(esRepartidorSuspendido('El repartidor no está habilitado para operar'), false);
  assert.equal(esRepartidorSuspendido(undefined), false);
  assert.match(avisoNoHabilitado(true).titulo, /suspendida/);
  assert.match(avisoNoHabilitado(false).titulo, /Aún no estás habilitado/);
});

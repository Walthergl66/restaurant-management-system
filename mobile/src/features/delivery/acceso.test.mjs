import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const codigo = ts.transpileModule(readFileSync(new URL('./acceso.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = await import(`data:text/javascript;base64,${Buffer.from(codigo).toString('base64')}`);
const { esRepartidorNoHabilitado, esRepartidorSuspendido, avisoNoHabilitado, motivoAccesoRepartidor, avisoAccesoRepartidor } = mod;

test('perfil inexistente se distingue', () => {
  assert.equal(motivoAccesoRepartidor(422, 'Tu perfil de repartidor a?n no est? configurado'), 'perfil_inexistente');
  const aviso = avisoAccesoRepartidor(422, 'Tu perfil de repartidor a?n no est? configurado');
  assert.match(aviso.titulo, /Perfil de repartidor no configurado/);
});

test('repartidor deshabilitado', () => {
  assert.equal(motivoAccesoRepartidor(422, 'El repartidor no est? habilitado para operar'), 'deshabilitado');
  const aviso = avisoAccesoRepartidor(422, 'El repartidor no est? habilitado para operar');
  assert.match(aviso.titulo, /habilitado para repartir/);
});

test('HTTP 403 por permisos no se trata como no habilitado', () => {
  assert.equal(motivoAccesoRepartidor(403, 'Acceso denegado'), 'permisos_insuficientes');
  assert.equal(motivoAccesoRepartidor(403, ''), 'permisos_insuficientes');
  const aviso = avisoAccesoRepartidor(403, '');
  assert.match(aviso.texto, /No tienes permisos/);
  assert.equal(/A?n no est?s habilitado/.test(aviso.titulo), false);
});

test('HTTP 403 vac?o no se interpreta como falta de habilitaci?n', () => {
  const aviso = avisoAccesoRepartidor(403, undefined);
  assert.equal(motivoAccesoRepartidor(403, undefined), 'permisos_insuficientes');
  assert.match(aviso.titulo, /Sin permisos/);
});

test('HTTP 500 es error de servidor, no falta de habilitaci?n', () => {
  assert.equal(motivoAccesoRepartidor(500, 'Error interno'), 'servidor');
  assert.equal(esRepartidorNoHabilitado(500, 'Error interno'), false);
  const aviso = avisoAccesoRepartidor(500, 'Error interno');
  assert.match(aviso.texto, /No pudimos consultar tu estado/);
});

test('error de red', () => {
  assert.equal(motivoAccesoRepartidor(0, 'Network Error'), 'conexion');
  assert.equal(esRepartidorNoHabilitado(0, 'Network Error'), false);
  const aviso = avisoAccesoRepartidor(0, 'Network Error');
  assert.match(aviso.texto, /No pudimos consultar tu estado/);
});

test('suspendido se distingue', () => {
  assert.equal(motivoAccesoRepartidor(422, 'El repartidor no est? habilitado para operar: su cuenta est? suspendida'), 'suspendido');
  assert.equal(esRepartidorSuspendido('su cuenta est? suspendida'), true);
  assert.match(avisoNoHabilitado(true).titulo, /suspendida/);
});

test('usuario habilitado sin entregas no es estado de error', () => {
  // el estado "sin entregas" lo maneja la pantalla cuando datos llegan vac?os; el clasificador no debe bloquear.
  assert.equal(motivoAccesoRepartidor(200, ''), null);
  assert.equal(esRepartidorNoHabilitado(200, ''), false);
});

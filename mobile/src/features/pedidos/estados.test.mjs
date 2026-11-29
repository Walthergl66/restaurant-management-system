import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const codigo = ts.transpileModule(readFileSync(new URL('./estados.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { ESTADOS_PEDIDO, ETIQUETA_ESTADO, etiquetaEstado, esEstadoActivo, debeMostrarPin, pinParaMostrar } =
  await import(`data:text/javascript;base64,${Buffer.from(codigo).toString('base64')}`);

test('todos los estados del pedido tienen etiqueta, incluido ENVIADO', () => {
  for (const estado of ESTADOS_PEDIDO) {
    assert.ok(ETIQUETA_ESTADO[estado], `falta la etiqueta de ${estado}`);
  }
  assert.equal(etiquetaEstado('ENVIADO'), 'Enviado para entrega');
});

test('un estado desconocido se muestra tal cual en vez de romper', () => {
  assert.equal(etiquetaEstado('OTRO'), 'OTRO');
});

test('un pedido enviado para entrega sigue activo; entregado y anulado ya no', () => {
  assert.equal(esEstadoActivo('ENVIADO'), true);
  assert.equal(esEstadoActivo('LISTO'), true);
  assert.equal(esEstadoActivo('ENTREGADO'), false);
  assert.equal(esEstadoActivo('ANULADO'), false);
});

test('el PIN solo se pide en un domicilio en curso', () => {
  for (const estado of ['CONFIRMADO', 'EN_PREPARACION', 'LISTO', 'ENVIADO']) {
    assert.equal(debeMostrarPin(estado, 'DOMICILIO'), true, estado);
  }
  assert.equal(debeMostrarPin('BORRADOR', 'DOMICILIO'), false);
  assert.equal(debeMostrarPin('ENTREGADO', 'DOMICILIO'), false);
  assert.equal(debeMostrarPin('ANULADO', 'DOMICILIO'), false);
  assert.equal(debeMostrarPin('LISTO', 'RETIRAR'), false);
  assert.equal(debeMostrarPin('LISTO', null), false);
  assert.equal(debeMostrarPin('LISTO', 'domicilio'), true);
});

test('el PIN solo se muestra si son exactamente 4 dígitos', () => {
  assert.equal(pinParaMostrar('1234'), '1234');
  assert.equal(pinParaMostrar('0007'), '0007');
  for (const malo of ['12', '12345', '12a4', '', null, undefined, 1234, {}]) {
    assert.equal(pinParaMostrar(malo), null, JSON.stringify(malo));
  }
});

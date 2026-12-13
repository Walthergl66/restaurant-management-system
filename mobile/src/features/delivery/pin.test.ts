import test from 'node:test';
import assert from 'node:assert/strict';
import { esPinValido, limpiarPin, LONGITUD_PIN } from './pin.ts';

test('el PIN tiene 4 dígitos', () => {
  assert.equal(LONGITUD_PIN, 4);
});

test('solo se acepta un PIN de exactamente 4 dígitos', () => {
  assert.equal(esPinValido('1234'), true);
  assert.equal(esPinValido('0000'), true);
  for (const malo of ['123', '12345', '12a4', '', ' 123', '1 34', null, undefined]) {
    assert.equal(esPinValido(malo), false, `debía ser inválido: ${JSON.stringify(malo)}`);
  }
});

test('al teclear se descartan las letras y se recorta a 4 dígitos', () => {
  assert.equal(limpiarPin('12a4'), '124');
  assert.equal(limpiarPin('123456'), '1234');
  assert.equal(limpiarPin(' 1-2 3 '), '123');
  assert.equal(limpiarPin(''), '');
  assert.equal(limpiarPin(null), '');
  assert.equal(limpiarPin(undefined), '');
});

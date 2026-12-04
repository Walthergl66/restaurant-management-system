import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerConfig } from './config.ts';

const base = { BACKEND_URL: 'http://x:8080/', AGENTE_USUARIO: 'u', AGENTE_CLAVE: 'c' };
const general = JSON.stringify({ tipo: 'usb', valor: 'Restonia-Termica.' });

test('impresoraPorDefectoSinAreasEsValida', () => {
  const c = leerConfig({ ...base, IMPRESORA_POR_DEFECTO: general });
  assert.deepEqual(c.impresoraPorDefecto, { tipo: 'usb', valor: 'Restonia-Termica.' });
  assert.deepEqual(c.areas, {});
});

test('areasSolasSiguenSiendoValidas', () => {
  const c = leerConfig({ ...base, AREAS: JSON.stringify({ Cocina: { tipo: 'com', valor: 'COM3' } }) });
  assert.equal(c.impresoraPorDefecto, undefined);
  assert.equal(c.areas.Cocina.valor, 'COM3');
});

test('sinImpresoraPorDefectoNiAreasFalla', () => {
  assert.throws(() => leerConfig(base), /IMPRESORA_POR_DEFECTO/);
});

test('impresoraPorDefectoMalFormadaFalla', () => {
  assert.throws(() => leerConfig({ ...base, IMPRESORA_POR_DEFECTO: 'no-json' }), /IMPRESORA_POR_DEFECTO no es un JSON válido/);
  assert.throws(
    () => leerConfig({ ...base, IMPRESORA_POR_DEFECTO: JSON.stringify({ tipo: 'lpt', valor: 'x' }) }),
    /IMPRESORA_POR_DEFECTO necesita tipo "usb" o "com" y un valor/,
  );
});

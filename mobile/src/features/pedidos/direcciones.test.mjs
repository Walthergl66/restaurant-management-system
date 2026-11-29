import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const codigo = ts.transpileModule(readFileSync(new URL('./direcciones.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { formDesdeDireccion, coordDesdeDireccion, direccionSinCambios } = await import(
  `data:text/javascript;base64,${Buffer.from(codigo).toString('base64')}`
);

const guardada = {
  id: 7, clienteId: 1, etiqueta: 'Casa', direccion: 'Av. Siempre Viva 742', telefono: null,
  observaciones: null, referencia: 'portón negro', lat: -0.18, lng: -78.47, activa: true, creadoAt: '2026-11-28T10:00:00Z',
};

test('al elegir una dirección guardada se rellena el formulario (teléfono y referencia vacíos si no hay)', () => {
  assert.deepEqual(formDesdeDireccion(guardada), {
    etiqueta: 'Casa', direccion: 'Av. Siempre Viva 742', telefono: '', referencia: 'portón negro',
  });
  assert.deepEqual(formDesdeDireccion({ ...guardada, referencia: null, telefono: '0999999999' }), {
    etiqueta: 'Casa', direccion: 'Av. Siempre Viva 742', telefono: '0999999999', referencia: '',
  });
});

test('la ubicación guardada sale como coordenada; una dirección antigua sin punto, nula', () => {
  assert.deepEqual(coordDesdeDireccion(guardada), { latitude: -0.18, longitude: -78.47 });
  assert.equal(coordDesdeDireccion({ ...guardada, lat: null, lng: null }), null);
});

test('si no se tocó nada se reutiliza la dirección guardada (no se crea otra)', () => {
  const form = formDesdeDireccion(guardada);
  assert.equal(direccionSinCambios(guardada, form, { latitude: -0.18, longitude: -78.47 }), true);
  // espacios alrededor no cuentan como cambio
  assert.equal(direccionSinCambios(guardada, { ...form, direccion: '  Av. Siempre Viva 742 ' }, { latitude: -0.18, longitude: -78.47 }), true);
});

test('cualquier cambio de texto o de punto obliga a guardar una dirección nueva', () => {
  const form = formDesdeDireccion(guardada);
  const punto = { latitude: -0.18, longitude: -78.47 };
  assert.equal(direccionSinCambios(guardada, { ...form, referencia: 'portón blanco' }, punto), false);
  assert.equal(direccionSinCambios(guardada, { ...form, etiqueta: 'Oficina' }, punto), false);
  assert.equal(direccionSinCambios(guardada, form, { latitude: -0.19, longitude: -78.47 }), false);
  assert.equal(direccionSinCambios(guardada, form, null), false);
});

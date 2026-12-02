import { test } from 'node:test';
import assert from 'node:assert/strict';
import { argumentosPowerShell, SCRIPT_RAW, crearImpresoras } from './printers.ts';

test('elNombreDeLaImpresoraViajaComoArgumentoYNoDentroDelScript', () => {
  const nombre = `POS58C3"; Remove-Item C:\\ -Recurse; "`;
  const args = argumentosPowerShell('C:\\tmp\\raw.ps1', nombre);
  assert.deepEqual(args.slice(-2), ['-Impresora', nombre]);
  assert.ok(!SCRIPT_RAW.includes(nombre));
  assert.ok(args.includes('-File'));
  assert.ok(!args.includes('-Command'));
});

test('crearImpresorasHaceUnaPorArea', () => {
  const r = crearImpresoras({ Cocina: { tipo: 'usb', valor: 'POS58C3' }, Barra: { tipo: 'com', valor: 'COM3' } });
  assert.deepEqual(Object.keys(r).sort(), ['Barra', 'Cocina']);
});

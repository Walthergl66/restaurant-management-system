import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { impresoraCom, type PuertoLike } from './printers.ts';

/** Puerto falso: registra las operaciones; `retrasoOpenMs` simula un open colgado. */
function puertoFalso(retrasoOpenMs = 0) {
  const ops: string[] = [];
  const puerto = Object.assign(new EventEmitter(), {
    isOpen: false,
    open(cb: (e?: Error | null) => void) {
      setTimeout(() => { puerto.isOpen = true; ops.push('open'); cb(); }, retrasoOpenMs);
    },
    write(_d: Buffer, cb: (e?: Error | null) => void) {
      ops.push('write');
      puerto.emit('error', new Error('dispositivo desconectado')); // error espontáneo a mitad de la impresión
      cb();
    },
    drain(cb: (e?: Error | null) => void) { ops.push('drain'); cb(); },
    close(cb: (e?: Error | null) => void) { puerto.isOpen = false; ops.push('close'); cb(); },
  });
  return { puerto: puerto as unknown as PuertoLike, ops };
}

test('elFlujoNormalAbreEscribeDrenaYCierra', async () => {
  const { puerto, ops } = puertoFalso();
  await impresoraCom('COM3', 1000, { abrirPuerto: () => puerto, log: () => {} }).imprimir(new Uint8Array([1]));
  assert.deepEqual(ops, ['open', 'write', 'drain', 'close']);
});

test('unErrorEspontaneoDelPuertoSeRegistraYNoLanza', async () => {
  const { puerto } = puertoFalso();
  const registros: string[] = [];
  await impresoraCom('COM3', 1000, { abrirPuerto: () => puerto, log: (m) => registros.push(m) })
    .imprimir(new Uint8Array([1]));
  assert.ok(registros.some((m) => m.includes('COM3') && m.includes('desconectado')));
});

test('unOpenQueTerminaTardeCierraElPuertoYNoEscribe', async () => {
  const { puerto, ops } = puertoFalso(80);
  const impresora = impresoraCom('COM3', 20, { abrirPuerto: () => puerto, log: () => {} });
  await assert.rejects(impresora.imprimir(new Uint8Array([1])), /no respondió en 20 ms/);
  await new Promise((r) => setTimeout(r, 150)); // el open completa después del timeout
  assert.deepEqual(ops, ['open', 'close']);
  assert.equal(puerto.isOpen, false);
});

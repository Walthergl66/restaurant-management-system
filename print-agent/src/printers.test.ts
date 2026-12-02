import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { argumentosPowerShell, SCRIPT_RAW, crearImpresoras, ejecutarPowerShell, type SpawnFn } from './printers.ts';

/** Proceso hijo simulado; `alIniciar` decide qué le pasa. */
function falsoSpawn(alIniciar: (ps: any) => void): { lanzar: SpawnFn; muerto: () => boolean } {
  let muerto = false;
  const lanzar: SpawnFn = () => {
    const ps: any = new EventEmitter();
    ps.stderr = new EventEmitter();
    ps.stdin = Object.assign(new EventEmitter(), { end: () => {} });
    ps.kill = () => { muerto = true; };
    queueMicrotask(() => alIniciar(ps));
    return ps;
  };
  return { lanzar, muerto: () => muerto };
}

test('unErrorDeStdinRechazaSinExcepcionNoCapturada', async () => {
  const { lanzar } = falsoSpawn((ps) => ps.stdin.emit('error', new Error('EPIPE')));
  await assert.rejects(ejecutarPowerShell(lanzar, 'x.ps1', 'P', 'AAA=', 1000), /EPIPE/);
});

test('siPowerShellNoExisteLaPromesaRechaza', async () => {
  const { lanzar } = falsoSpawn((ps) => ps.emit('error', new Error('spawn powershell.exe ENOENT')));
  await assert.rejects(ejecutarPowerShell(lanzar, 'x.ps1', 'P', 'AAA=', 1000), /ENOENT/);
  const lanzaAlTiro: SpawnFn = () => { throw new Error('no se pudo lanzar'); };
  await assert.rejects(ejecutarPowerShell(lanzaAlTiro, 'x.ps1', 'P', 'AAA=', 1000), /no se pudo lanzar/);
});

test('powerShellColgadoSeMataAlVencerElTiempo', async () => {
  const { lanzar, muerto } = falsoSpawn(() => {}); // nunca cierra
  await assert.rejects(ejecutarPowerShell(lanzar, 'x.ps1', 'P', 'AAA=', 20), /no terminó en 20 ms/);
  assert.equal(muerto(), true);
});

test('powerShellConCodigoDistintoDeCeroRechaza', async () => {
  const { lanzar } = falsoSpawn((ps) => { ps.stderr.emit('data', 'sin permisos'); ps.emit('close', 1); });
  await assert.rejects(ejecutarPowerShell(lanzar, 'x.ps1', 'P', 'AAA=', 1000), /código 1: sin permisos/);
});

test('powerShellCorrectoResuelve', async () => {
  const { lanzar } = falsoSpawn((ps) => ps.emit('close', 0));
  await ejecutarPowerShell(lanzar, 'x.ps1', 'P', 'AAA=', 1000);
});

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

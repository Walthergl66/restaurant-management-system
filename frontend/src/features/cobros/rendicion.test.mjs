import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const { outputText } = ts.transpileModule(readFileSync(new URL('./rendicion.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
})
const { interpretarRecepcion, totalDeRendiciones, etiquetaEntrega, metodosParaCobrar, metodoInicial } =
  await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

test('un monto vacío significa "recibí lo cobrado" y no pide motivo', () => {
  assert.deepEqual(interpretarRecepcion('', '', 14), { ok: true, montoRecibido: 14, difiere: false })
  assert.deepEqual(interpretarRecepcion('   ', '', 14), { ok: true, montoRecibido: 14, difiere: false })
})

test('el mismo monto, con coma o punto, no cuenta como diferencia', () => {
  assert.deepEqual(interpretarRecepcion('14', '', 14), { ok: true, montoRecibido: 14, difiere: false })
  assert.deepEqual(interpretarRecepcion('14,00', '', 14), { ok: true, montoRecibido: 14, difiere: false })
  assert.deepEqual(interpretarRecepcion('10,38', '', 10.38), { ok: true, montoRecibido: 10.38, difiere: false })
})

test('si el monto difiere hace falta el motivo', () => {
  const sinMotivo = interpretarRecepcion('12', '', 14)
  assert.equal(sinMotivo.ok, false)
  assert.match(sinMotivo.error, /motivo/i)
  assert.deepEqual(interpretarRecepcion('12', ' Faltó vuelto ', 14), { ok: true, montoRecibido: 12, difiere: true, motivo: 'Faltó vuelto' })
})

test('rechaza montos que no son números o son negativos', () => {
  for (const malo of ['abc', '-3', '1e3x', '12 usd']) {
    const r = interpretarRecepcion(malo, 'x', 14)
    assert.equal(r.ok, false, `debía rechazar "${malo}"`)
  }
})

test('el total de las rendiciones suma lo que debe cada repartidor', () => {
  assert.equal(totalDeRendiciones([]), 0)
  assert.equal(totalDeRendiciones([{ total: 10.5 }, { total: 4.25 }]), 14.75)
})

test('en caja se cobra con los métodos habilitados; el efectivo de un domicilio lo cobra el repartidor', () => {
  assert.deepEqual(metodosParaCobrar('RETIRAR', ['EFECTIVO', 'TRANSFERENCIA', 'TARJETA']), ['EFECTIVO', 'TRANSFERENCIA'])
  assert.deepEqual(metodosParaCobrar('DOMICILIO', ['EFECTIVO', 'TRANSFERENCIA']), ['TRANSFERENCIA'])
  assert.deepEqual(metodosParaCobrar('RETIRAR', []), [])
})

test('el método inicial es el que eligió el cliente si se puede usar; si no, el primero disponible', () => {
  assert.equal(metodoInicial('TRANSFERENCIA', ['EFECTIVO', 'TRANSFERENCIA']), 'TRANSFERENCIA')
  assert.equal(metodoInicial('EFECTIVO', ['TRANSFERENCIA']), 'TRANSFERENCIA')
  assert.equal(metodoInicial('EFECTIVO', []), '')
})

test('etiquetas de entrega y de cómo pagó el cliente', () => {
  assert.equal(etiquetaEntrega('RETIRAR'), 'Retiro en el local')
  assert.equal(etiquetaEntrega('DOMICILIO'), 'Domicilio')
})

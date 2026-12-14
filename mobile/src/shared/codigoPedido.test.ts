import test from 'node:test'
import assert from 'node:assert/strict'
import { codigoCorto } from './codigoPedido.ts'

test('abrevia el código generado por el móvil a sus últimos 6 caracteres', () => {
  assert.equal(codigoCorto('MOB-MX8NVKVWVGV85G'), 'VGV85G')
})

test('deja igual los códigos de 8 caracteres o menos', () => {
  assert.equal(codigoCorto('1042'), '1042')
  assert.equal(codigoCorto('ABCDEFGH'), 'ABCDEFGH')
})

test('tolera valores vacíos', () => {
  assert.equal(codigoCorto(''), '')
  assert.equal(codigoCorto(null), '')
  assert.equal(codigoCorto(undefined), '')
})

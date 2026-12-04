import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const source = readFileSync(new URL('./codigoPedido.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
})
const { codigoCorto } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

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

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const transpilar = (archivo) => ts.transpileModule(readFileSync(new URL(archivo, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText
const comoModulo = (codigo) => `data:text/javascript;base64,${Buffer.from(codigo).toString('base64')}`

const { avisoImpresion } = await import(comoModulo(transpilar('./impresion.ts')))

test('una impresión fallida es un aviso crítico', () => {
  assert.deepEqual(avisoImpresion({ impresion: 'FALLIDO' }), { texto: 'No se imprimió', critico: true })
})

test('una impresión pendiente avisa sin ser crítica', () => {
  assert.deepEqual(avisoImpresion({ impresion: 'PENDIENTE' }), { texto: 'Imprimiendo…', critico: false })
})

test('una impresión enviada o sin orden no muestra aviso', () => {
  assert.equal(avisoImpresion({ impresion: 'ENVIADO' }), null)
  assert.equal(avisoImpresion({ impresion: null }), null)
  assert.equal(avisoImpresion({}), null)
})

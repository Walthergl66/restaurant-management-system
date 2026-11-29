import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const { outputText } = ts.transpileModule(readFileSync(new URL('./cobertura.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
})
const { interpretarRadio, radioEnMetros, etiquetaRadio, RADIO_MAX_KM } =
  await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

test('un campo vacío significa quitar el límite', () => {
  assert.deepEqual(interpretarRadio(''), { ok: true, km: null })
  assert.deepEqual(interpretarRadio('   '), { ok: true, km: null })
})

test('acepta números positivos, también con coma decimal', () => {
  assert.deepEqual(interpretarRadio('5'), { ok: true, km: 5 })
  assert.deepEqual(interpretarRadio('7.5'), { ok: true, km: 7.5 })
  assert.deepEqual(interpretarRadio('7,5'), { ok: true, km: 7.5 })
  assert.deepEqual(interpretarRadio(' 12 '), { ok: true, km: 12 })
})

test('redondea a dos decimales como el backend', () => {
  assert.deepEqual(interpretarRadio('5.456'), { ok: true, km: 5.46 })
})

test('rechaza cero, negativos, texto y el valor por encima del máximo', () => {
  for (const malo of ['0', '-3', 'abc', '5 km', '1e2x', '501', '500.01']) {
    const r = interpretarRadio(malo)
    assert.equal(r.ok, false, `debía rechazar "${malo}"`)
    assert.ok(r.error.length > 0)
  }
  assert.deepEqual(interpretarRadio(String(RADIO_MAX_KM)), { ok: true, km: 500 })
})

test('el círculo del mapa se dibuja en metros', () => {
  assert.equal(radioEnMetros(5), 5000)
  assert.equal(radioEnMetros(0.5), 500)
})

test('la etiqueta dice "Sin límite" o los kilómetros', () => {
  assert.equal(etiquetaRadio(null), 'Sin límite')
  assert.equal(etiquetaRadio(5), '5 km')
  assert.equal(etiquetaRadio(7.5), '7,5 km')
})

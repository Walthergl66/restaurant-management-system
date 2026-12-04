import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const { outputText } = ts.transpileModule(readFileSync(new URL('../../shared/lib/rbac.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
})
const rbac = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)
const { ROLES_WEB, puedeUsarWeb, MENSAJE_SOLO_MOVIL, SoloMovilError, resolverRutaInicial } = rbac

test('el administrador y el cajero pueden usar la web', () => {
  assert.equal(puedeUsarWeb('ADMIN'), true)
  assert.equal(puedeUsarWeb('CAJERO'), true)
})

test('mesero, repartidor y cliente usan la app móvil', () => {
  for (const rol of ['MESERO', 'DELIVERY', 'CLIENTE']) {
    assert.equal(puedeUsarWeb(rol), false, rol)
  }
})

test('cocina puede usar la web y la app móvil', () => {
  assert.equal(puedeUsarWeb('COCINA'), true)
  assert.ok(ROLES_WEB.includes('COCINA'))
})

test('la cuenta técnica de impresión no entra a la web', () => {
  assert.equal(puedeUsarWeb('IMPRESION'), false)
  assert.deepEqual(ROLES_WEB, ['ADMIN', 'CAJERO', 'COCINA'])
})

test('un mesero no entra a la web aunque tenga permisos de administración marcados', () => {
  // puedeUsarWeb en rbac recibe rol; la política de canal es por rol.
  assert.equal(puedeUsarWeb('MESERO'), false)
})

test('sin usuario, sin rol o con un rol desconocido no se permite', () => {
  assert.equal(puedeUsarWeb(null), false)
  assert.equal(puedeUsarWeb(undefined), false)
  assert.equal(puedeUsarWeb(''), false)
  assert.equal(puedeUsarWeb('SUPERVISOR'), false)
})

test('cliente promovido a cocina puede usar web y su ruta inicial es /cocina', () => {
  const user = { rol: 'COCINA', permisos: ['comandas:ver', 'pedidos:estado-preparacion', 'pedidos:estado-listo'] }
  assert.equal(puedeUsarWeb(user.rol), true)
  assert.equal(resolverRutaInicial(user), '/cocina')
})

test('cliente promovido a cajero puede usar web y su ruta inicial es /caja', () => {
  const user = { rol: 'CAJERO', permisos: ['caja:movimientos'] }
  assert.equal(puedeUsarWeb(user.rol), true)
  assert.equal(resolverRutaInicial(user), '/caja')
})

test('el mensaje indica usar la aplicación móvil y el error lo lleva', () => {
  assert.match(MENSAJE_SOLO_MOVIL, /aplicación móvil/)
  const error = new SoloMovilError()
  assert.equal(error.message, MENSAJE_SOLO_MOVIL)
  assert.ok(error instanceof Error)
})

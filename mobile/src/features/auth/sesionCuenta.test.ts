import test from 'node:test';
import assert from 'node:assert/strict';
import { cuentaCambio, motivoDeRechazo, MOTIVOS_CIERRE, puedeUsarMovil } from './sesionCuenta.ts';
import type { UsuarioInfo } from './types.ts';

const usuario = (rol: string | null, ...permisos: string[]): UsuarioInfo => ({ id: 1, username: 'u', nombre: 'U', activo: true, rol, permisos });

test('cliente, mesero, cocina y repartidor pueden usar el móvil', () => {
  assert.equal(puedeUsarMovil(usuario('CLIENTE')), true);
  assert.equal(puedeUsarMovil(usuario('DELIVERY')), true);
  assert.equal(puedeUsarMovil(usuario('MESERO', 'pedidos:crear')), true);
  assert.equal(puedeUsarMovil(usuario('COCINA', 'pedidos:estado-preparacion')), true);
});

test('administrador y cajero son de la web y no pueden usar el móvil', () => {
  assert.equal(puedeUsarMovil(usuario('ADMIN', 'usuarios:editar', 'pedidos:crear')), false);
  assert.equal(puedeUsarMovil(usuario('CAJERO', 'pagos:cobrar', 'pagos:rendiciones-ver')), false);
});

test('un rol desconocido sin permisos de operación móvil tampoco entra', () => {
  assert.equal(puedeUsarMovil(usuario('IMPRESION', 'comandas:ver')), false);
  assert.equal(puedeUsarMovil(null), false);
});

test('una cuenta desactivada no puede usar el móvil', () => {
  assert.equal(puedeUsarMovil({ ...usuario('CLIENTE'), activo: false }), false);
});

test('detecta cambios de rol, permisos, estado o nombre, sin importar el orden de los permisos', () => {
  const antes = usuario('MESERO', 'pedidos:crear', 'pedidos:entregar');
  assert.equal(cuentaCambio(antes, usuario('MESERO', 'pedidos:entregar', 'pedidos:crear')), false);
  assert.equal(cuentaCambio(antes, usuario('COCINA', 'pedidos:crear', 'pedidos:entregar')), true);
  assert.equal(cuentaCambio(antes, usuario('MESERO', 'pedidos:crear')), true);
  assert.equal(cuentaCambio(antes, { ...antes, nombre: 'Otro' }), true);
  assert.equal(cuentaCambio(null, antes), true);
});

test('el rechazo de la renovación por cuenta desactivada se distingue de una sesión vencida', () => {
  assert.equal(motivoDeRechazo('El usuario está desactivado'), 'desactivada');
  assert.equal(motivoDeRechazo('Token de refresco vencido o revocado'), 'expirada');
  assert.equal(motivoDeRechazo(undefined), 'expirada');
});

test('cada motivo tiene un aviso para el usuario', () => {
  assert.match(MOTIVOS_CIERRE.desactivada, /desactivada/);
  assert.match(MOTIVOS_CIERRE.web, /web/);
  assert.match(MOTIVOS_CIERRE.expirada, /sesión/);
});

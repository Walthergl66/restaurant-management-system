import test from 'node:test';
import assert from 'node:assert/strict';
import { grupoInicio } from './rutaInicial.ts';
import type { UsuarioInfo } from './types.ts';

const usuario = (...permisos: string[]): UsuarioInfo => ({ id: 1, username: 'u', nombre: 'U', activo: true, rol: 'X', permisos });

test('repartidor va a delivery', () => {
  assert.equal(grupoInicio(usuario('delivery:mis-entregas')), '/(delivery)');
});

test('quien solo opera cocina va a la pantalla de cocina', () => {
  assert.equal(grupoInicio(usuario('pedidos:estado-preparacion', 'comandas:ver')), '/(kitchen)');
});

test('el mesero va a su pantalla aunque tenga permisos de cocina', () => {
  assert.equal(grupoInicio(usuario('pedidos:estado-preparacion', 'pedidos:crear')), '/(waiter)');
});

test('mesero va a la pantalla de mesero', () => {
  assert.equal(grupoInicio(usuario('pedidos:crear', 'mesas:ver')), '/(waiter)');
});

test('el repartidor tiene prioridad sobre cocina y mesero', () => {
  assert.equal(grupoInicio(usuario('delivery:mis-entregas', 'pedidos:estado-preparacion', 'pedidos:crear')), '/(delivery)');
});

test('cliente y sesión ausente van a las pestañas', () => {
  assert.equal(grupoInicio(usuario('clientes:menu-ver')), '/(tabs)');
  assert.equal(grupoInicio(null), '/(tabs)');
  assert.equal(grupoInicio({ id: 1, username: 'u', nombre: 'U', rol: 'CLIENTE' } as UsuarioInfo /* sin permisos: el backend puede omitirlos */), '/(tabs)');
});

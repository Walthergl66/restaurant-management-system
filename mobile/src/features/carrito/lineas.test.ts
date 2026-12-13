import test from 'node:test';
import assert from 'node:assert/strict';
import { claveLinea, aLineaPedido } from './lineas.ts';
import type { CartItem } from './types.ts';
import { parcial } from '../../test/parcial.ts';

const item = (campos: Partial<CartItem>): CartItem => ({ ...base, ...campos });
const base = parcial<CartItem>({ producto: { id: 2 }, cantidad: 1, extras: [{ id: 1 }, { id: 3 }], ingredientesRemovidos: [] });

test('separa el producto normal del producto sin ingredientes', () => {
  assert.notEqual(claveLinea(base), claveLinea(item({ ingredientesRemovidos: ['Cebolla'] })));
});
test('el orden de selección no crea combinaciones distintas', () => {
  const conDos = item({ ingredientesRemovidos: ['Cebolla', 'Tomate'] });
  assert.equal(claveLinea(conDos), claveLinea({ ...conDos, extras: [...conDos.extras].reverse(), ingredientesRemovidos: ['Tomate', 'Cebolla'] }));
});
test('transmite ingredientes sin inventar precios en el contrato', () => {
  assert.deepEqual(aLineaPedido(item({ ingredientesRemovidos: ['Cebolla'] })), {
    productoId: 2, cantidad: 1, extraIds: [1, 3], ingredientesRemovidos: ['Cebolla'], observaciones: undefined,
  });
});

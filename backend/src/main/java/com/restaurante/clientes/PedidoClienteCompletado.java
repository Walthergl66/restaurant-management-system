package com.restaurante.clientes;

import java.time.Instant;

/**
 * Evento que se publica cuando un pedido de la app queda completado: entregado y
 * cobrado, lo que ocurra al final. Se dispara en la misma transacción que la entrega
 * o el cobro, y solo una vez por pedido ({@code completadoAt} no cambia).
 */
public record PedidoClienteCompletado(Long pedidoClienteId, String codigo, Instant completadoAt) {
}

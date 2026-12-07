package com.restaurante.pedidos;

import java.time.Instant;

/**
 * Evento que se publica cuando un pedido de mesa queda completado: entregado y
 * cobrado. Se dispara en la misma transacción que la entrega o el cobro, y solo
 * una vez por pedido ({@code completadoAt} no cambia).
 */
public record PedidoCompletado(String pedidoCodigo, Instant completadoAt) {
}

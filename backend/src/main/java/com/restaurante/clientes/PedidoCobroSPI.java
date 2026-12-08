package com.restaurante.clientes;

import java.math.BigDecimal;

/**
 * Vista de un pedido de la app para cobrarlo en caja: qué es, cómo se paga y cuánto vale. No incluye datos de
 * entrega ni el PIN.
 *
 * @param estado        estado del pedido (CONFIRMADO, EN_PREPARACION, LISTO, ENVIADO, ENTREGADO...)
 * @param metodoEntrega "RETIRAR" o "DOMICILIO"
 * @param metodoPago    método que el cliente eligió al pedir (EFECTIVO o TRANSFERENCIA)
 * @param total         lo que debe pagar el cliente (subtotal más costo de entrega)
 */
public record PedidoCobroSPI(
        Long pedidoClienteId,
        String codigo,
        String estado,
        String metodoEntrega,
        String metodoPago,
        BigDecimal total,
        String clienteNombre,
        java.time.Instant creadoAt,
        java.time.Instant noCobradoAt) {
}

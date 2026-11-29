package com.restaurante.delivery.application;

import com.restaurante.clientes.PedidoDomicilioSPI;

import java.math.BigDecimal;

/**
 * Pedido a domicilio enviado para entrega que un repartidor puede tomar. Es lo mínimo para decidir: solo el
 * PRIMER nombre del cliente, la dirección y su punto en el mapa. El teléfono, los apellidos y la referencia
 * se conocen al tomarlo ({@link EntregaResumen}); el PIN de entrega no aparece nunca.
 */
public record PedidoDisponible(
        Long pedidoClienteId,
        String codigo,
        String clienteNombre,
        String direccion,
        BigDecimal lat,
        BigDecimal lng) {

    static PedidoDisponible de(PedidoDomicilioSPI p) {
        return new PedidoDisponible(
                p.pedidoClienteId(),
                p.codigo(),
                primerNombre(p.clienteNombre()),
                p.direccion(),
                p.lat(),
                p.lng());
    }

    static String primerNombre(String nombreCompleto) {
        if (nombreCompleto == null || nombreCompleto.isBlank()) {
            return null;
        }
        return nombreCompleto.trim().split("\\s+")[0];
    }
}

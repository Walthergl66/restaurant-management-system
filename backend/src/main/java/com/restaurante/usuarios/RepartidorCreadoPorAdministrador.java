package com.restaurante.usuarios;

/**
 * Evento de dominio publicado (misma transacción) cuando un administrador crea una cuenta de repartidor
 * (rol DELIVERY) desde el panel. El módulo delivery lo escucha para dejar al repartidor HABILITADO: crear la
 * cuenta ya es la autorización, y así usuarios no depende de delivery.
 */
public record RepartidorCreadoPorAdministrador(Long usuarioId, String actor) {
}

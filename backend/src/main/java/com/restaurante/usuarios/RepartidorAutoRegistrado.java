package com.restaurante.usuarios;

/**
 * Evento publicado cuando un repartidor se auto-registra desde la app.
 * El perfil operativo debe quedar pendiente de habilitación por un administrador.
 */
public record RepartidorAutoRegistrado(Long usuarioId) {
}

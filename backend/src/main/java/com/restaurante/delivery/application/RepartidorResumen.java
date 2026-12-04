package com.restaurante.delivery.application;

import com.restaurante.delivery.domain.EstadoRepartidor;
import com.restaurante.delivery.domain.Repartidor;
import com.restaurante.usuarios.Usuarios;

import java.time.Instant;

/**
 * Vista de solo lectura de un repartidor para la capa web: no expone la
 * entidad JPA. {@code id} es null para una cuenta DELIVERY que aún no tiene
 * registro operativo (se muestra PENDIENTE); {@code username}, {@code nombre} y
 * {@code celular} salen de la cuenta de usuario.
 */
public record RepartidorResumen(
        Long id,
        Long usuarioId,
        String username,
        String nombre,
        String celular,
        EstadoRepartidor estado,
        String habilitadoPor,
        Instant habilitadoAt) {

    public static RepartidorResumen de(Repartidor repartidor, Usuarios.UsuarioResumen usuario) {
        return new RepartidorResumen(
                repartidor.getId(),
                repartidor.getUsuarioId(),
                usuario == null ? null : usuario.username(),
                usuario == null ? null : usuario.nombre(),
                usuario == null ? null : usuario.celular(),
                repartidor.getEstado(),
                repartidor.getHabilitadoPor(),
                repartidor.getHabilitadoAt());
    }

    /** Cuenta DELIVERY sin registro operativo todavía: nunca fue habilitada. */
    public static RepartidorResumen pendiente(Usuarios.UsuarioResumen usuario) {
        return new RepartidorResumen(null, usuario.id(), usuario.username(), usuario.nombre(), usuario.celular(),
                EstadoRepartidor.PENDIENTE, null, null);
    }
}

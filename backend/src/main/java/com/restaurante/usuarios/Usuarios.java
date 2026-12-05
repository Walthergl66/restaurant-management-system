package com.restaurante.usuarios;

import java.util.Optional;

/**
 * API pública del módulo usuarios para que otros módulos (clientes, auditoría...)
 * resuelvan usuarios sin romper el encapsulamiento de Spring Modulith.
 */
public interface Usuarios {

    Optional<UsuarioResumen> porUsername(String username);

    /**
     * Usuario bloqueado para escritura (PESSIMISTIC_WRITE). Solo para
     *  serializar operaciones de creación obligatorias por unicidad entre
     *  módulos.
     */
    Optional<UsuarioResumen> porUsernameBloqueado(String username);

    /** Cambia el correo (username) de un usuario y lo marca como pendiente de verificar. */
    void cambiarCorreo(Long usuarioId, String nuevoCorreo);

    /** Usuario por ID (para módulos que solo tienen el usuarioId). */
    Optional<UsuarioResumen> porId(Long id);

    /** Usuarios con ese rol, ordenados por id (p. ej. los repartidores para el panel de delivery). */
    java.util.List<UsuarioResumen> listarPorRol(String rolCodigo);

    /** Verifica si el usuario tiene un permiso efectivo (rol + overrides explícitos). */
    boolean tienePermiso(Long usuarioId, String permisoCodigo);

    /** Usuarios activos que tienen el permiso efectivo indicado. */
    java.util.List<UsuarioResumen> listarConPermiso(String permisoCodigo);

    record UsuarioResumen(Long id, String username, String nombre, String celular, String rolCodigo, boolean activo) {
    }
}

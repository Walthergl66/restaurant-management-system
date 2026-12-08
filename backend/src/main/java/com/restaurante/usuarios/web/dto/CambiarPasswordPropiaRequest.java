package com.restaurante.usuarios.web.dto;

import com.restaurante.shared.validation.PasswordSegura;
import jakarta.validation.constraints.NotBlank;

/**
 * Cambio de la contraseña propia: exige la contraseña actual además de la nueva.
 */
public record CambiarPasswordPropiaRequest(
        @NotBlank(message = "La contraseña actual es obligatoria")
        String passwordActual,

        @NotBlank(message = "La nueva contraseña es obligatoria")
        @PasswordSegura
        String nuevaPassword) {
}

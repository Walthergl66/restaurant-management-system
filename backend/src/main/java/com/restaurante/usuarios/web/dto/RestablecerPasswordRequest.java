package com.restaurante.usuarios.web.dto;

import com.restaurante.shared.validation.PasswordSegura;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * Restablecimiento de contraseña con el código de 8 dígitos de un solo uso (RF-45).
 */
public record RestablecerPasswordRequest(
        @NotBlank(message = "El código es obligatorio")
        @Pattern(regexp = "[0-9]{8}", message = "El código debe tener exactamente 8 dígitos")
        String token,

        @NotBlank(message = "La contraseña es obligatoria")
        @PasswordSegura
        String nuevaPassword) {
}

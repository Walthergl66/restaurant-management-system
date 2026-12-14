package com.restaurante.usuarios.web.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record VerificarRecuperacionRequest(
        @NotBlank @Size(max = 50) String username,
        @NotBlank @Pattern(regexp = "[0-9]{6}", message = "El código debe tener exactamente 6 dígitos") String token) {
}

package com.restaurante.caja.web.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record CierreRequest(
        @NotNull(message = "El monto real en caja es obligatorio")
        @DecimalMin(value = "0.00", message = "El monto real no puede ser negativo")
        BigDecimal montoReal,

        @DecimalMin(value = "0.00", message = "El retiro no puede ser negativo")
        BigDecimal retiroRecaudacion,

        @DecimalMin(value = "0.00", message = "El fondo restante no puede ser negativo")
        BigDecimal fondoRestante) {
}

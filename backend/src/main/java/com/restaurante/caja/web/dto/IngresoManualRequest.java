package com.restaurante.caja.web.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record IngresoManualRequest(
        @NotBlank String concepto,
        @NotNull @DecimalMin(value = "0.01") BigDecimal monto,
        String metodo,
        String observaciones
) {}

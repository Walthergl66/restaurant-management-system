package com.restaurante.caja.web.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.util.List;

public record ArqueoRequest(
        @NotNull @DecimalMin(value = "0.00") BigDecimal efectivoContado,
        String metodoConteo,
        String observaciones,
        @Valid List<ArqueoDenominacionRequest> denominaciones
) {}

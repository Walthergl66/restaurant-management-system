package com.restaurante.caja.web.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record AperturaRequest(
        @NotNull(message = "El monto inicial es obligatorio")
        @DecimalMin(value = "0.00", message = "El monto inicial no puede ser negativo")
        BigDecimal montoInicial,

        @Size(max = 200, message = "El motivo del ajuste no puede superar 200 caracteres")
        String ajusteMotivo) {
}

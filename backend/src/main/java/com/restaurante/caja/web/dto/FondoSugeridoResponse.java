package com.restaurante.caja.web.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record FondoSugeridoResponse(
        BigDecimal montoSugerido,
        String origen,
        Long turnoAnteriorId,
        BigDecimal fondoPredeterminado,
        Instant cierreAnteriorAt,
        boolean permiteAjuste) {
}

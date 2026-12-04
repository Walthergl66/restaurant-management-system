package com.restaurante.caja.web.dto;

import java.math.BigDecimal;
import java.util.List;

public record PreCierreResponse(
        Long cajaId,
        BigDecimal aperturaInicial,
        BigDecimal ingresos,
        BigDecimal egresos,
        BigDecimal efectivoEsperado,
        List<String> advertencias,
        List<String> bloqueos
) {}

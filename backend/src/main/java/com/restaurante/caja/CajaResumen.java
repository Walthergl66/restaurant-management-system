package com.restaurante.caja;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Vista de una caja para otros m?dulos y para la API.
 */
public record CajaResumen(
        Long id,
        String estado,
        BigDecimal aperturaInicial,
        BigDecimal cierreEsperado,
        BigDecimal cierreReal,
        BigDecimal diferencia,
        String abiertaPor,
        String cerradaPor,
        Instant abiertaAt,
        Instant cerradaAt,
        BigDecimal retiroRecaudacion,
        BigDecimal fondoRestante,
        BigDecimal fondoSugerido,
        String fondoOrigen,
        Long turnoAnteriorId) {

    public CajaResumen(Long id, String estado, BigDecimal aperturaInicial,
                       BigDecimal cierreEsperado, BigDecimal cierreReal, BigDecimal diferencia,
                       String abiertaPor, String cerradaPor, Instant abiertaAt, Instant cerradaAt) {
        this(id, estado, aperturaInicial, cierreEsperado, cierreReal, diferencia,
                abiertaPor, cerradaPor, abiertaAt, cerradaAt, null, null, null, null, null);
    }
}

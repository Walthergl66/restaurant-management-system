package com.restaurante.delivery.domain;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Distancia en línea recta: la misma medida que el círculo del radio de entrega que ve el administrador. */
class DistanciaTest {

    private static BigDecimal d(String valor) {
        return new BigDecimal(valor);
    }

    @Test
    void elMismoPuntoEstaAUnaDistanciaDeCero() {
        assertEquals(0, Distancia.kilometros(d("-0.180653"), d("-78.467834"), d("-0.180653"), d("-78.467834"))
                .compareTo(BigDecimal.ZERO));
    }

    @Test
    void unGradoDeLatitudSonUnos111Kilometros() {
        BigDecimal km = Distancia.kilometros(d("0"), d("-78"), d("1"), d("-78"));
        assertTrue(km.compareTo(d("111.0")) > 0 && km.compareTo(d("111.4")) < 0, "km: " + km);
    }

    @Test
    void unPuntoACincoKilometrosAlNorteSeMideCerca() {
        // 5 km en latitud ≈ 0.04496 grados
        BigDecimal km = Distancia.kilometros(d("-0.180653"), d("-78.467834"), d("-0.135693"), d("-78.467834"));
        assertTrue(km.compareTo(d("4.95")) >= 0 && km.compareTo(d("5.05")) <= 0, "km: " + km);
    }

    @Test
    void esSimetrica() {
        BigDecimal ida = Distancia.kilometros(d("-0.18"), d("-78.46"), d("-0.25"), d("-78.52"));
        BigDecimal vuelta = Distancia.kilometros(d("-0.25"), d("-78.52"), d("-0.18"), d("-78.46"));
        assertEquals(0, ida.compareTo(vuelta));
    }

    @Test
    void elResultadoTieneDosDecimales() {
        assertEquals(2, Distancia.kilometros(d("0"), d("0"), d("0.1"), d("0.1")).scale());
    }
}

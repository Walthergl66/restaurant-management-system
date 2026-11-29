package com.restaurante.delivery.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Distancia en línea recta entre dos puntos de la Tierra (fórmula de Haversine). Es la misma medida que el
 * círculo del radio de entrega que el administrador ve en el mapa, y no depende de ningún servicio externo.
 */
public final class Distancia {

    private static final double RADIO_TIERRA_KM = 6371.0088;

    private Distancia() {
    }

    /** Kilómetros en línea recta entre (lat1, lng1) y (lat2, lng2), con dos decimales. */
    public static BigDecimal kilometros(BigDecimal lat1, BigDecimal lng1, BigDecimal lat2, BigDecimal lng2) {
        double fi1 = Math.toRadians(lat1.doubleValue());
        double fi2 = Math.toRadians(lat2.doubleValue());
        double dFi = fi2 - fi1;
        double dLambda = Math.toRadians(lng2.doubleValue() - lng1.doubleValue());
        double a = Math.sin(dFi / 2) * Math.sin(dFi / 2)
                + Math.cos(fi1) * Math.cos(fi2) * Math.sin(dLambda / 2) * Math.sin(dLambda / 2);
        double km = 2 * RADIO_TIERRA_KM * Math.asin(Math.min(1.0, Math.sqrt(a)));
        return BigDecimal.valueOf(km).setScale(2, RoundingMode.HALF_UP);
    }
}

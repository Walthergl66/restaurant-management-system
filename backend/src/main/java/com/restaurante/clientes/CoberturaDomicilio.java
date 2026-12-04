package com.restaurante.clientes;

import java.math.BigDecimal;

/**
 * Zona de entrega a domicilio. La interfaz vive aquí (en el módulo que la consume) y la implementa el módulo
 * {@code delivery}, que es dueño de la configuración: así {@code clientes} no depende de {@code delivery}.
 */
public interface CoberturaDomicilio {

    String WITHIN_COVERAGE = "WITHIN_COVERAGE";
    String OUTSIDE_COVERAGE = "OUTSIDE_COVERAGE";
    String DELIVERY_DISABLED = "DELIVERY_DISABLED";
    String COVERAGE_NOT_CONFIGURED = "COVERAGE_NOT_CONFIGURED";
    String INVALID_LOCATION = "INVALID_LOCATION";

    /**
     * Evalúa si un punto de entrega está dentro de la cobertura vigente.
     *
     * @param lat latitud del punto de entrega, o null si no se marcó
     * @param lng longitud del punto de entrega, o null si no se marcó
     */
    EvaluacionCobertura evaluar(BigDecimal lat, BigDecimal lng);

    /**
     * Resultado de evaluar un punto.
     *
     * @param available    la entrega a domicilio está disponible para el punto
     * @param reason       código estable: WITHIN_COVERAGE, OUTSIDE_COVERAGE, DELIVERY_DISABLED, COVERAGE_NOT_CONFIGURED, INVALID_LOCATION
     * @param message      mensaje legible para mostrar al usuario
     * @param distanciaKm  distancia en línea recta al restaurante, o null si no aplica
     * @param radioKm      radio máximo configurado, o null si no aplica
     */
    record EvaluacionCobertura(boolean available, String reason, String message,
                               BigDecimal distanciaKm, BigDecimal radioKm) {

        /** Compatibilidad con código existente: había zona activa. */
        public boolean activa() {
            return WITHIN_COVERAGE.equals(reason) || OUTSIDE_COVERAGE.equals(reason);
        }

        /** Compatibilidad con código existente. */
        public boolean dentro() {
            return available;
        }

        /** Compatibilidad con código existente: faltaba punto en una zona activa. */
        public boolean sinPunto() {
            return INVALID_LOCATION.equals(reason) && radioKm != null;
        }
    }
}

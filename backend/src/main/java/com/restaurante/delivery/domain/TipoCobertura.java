package com.restaurante.delivery.domain;

/**
 * Modalidad de cobertura para pedidos a domicilio. Define si el restaurante acepta domicilios y cómo se valida la zona.
 */
public enum TipoCobertura {
    /** El restaurante no acepta pedidos a domicilio. */
    DESACTIVADA,
    /** Cobertura por radio máximo en kilómetros desde el restaurante. */
    RADIO,
    /** Cobertura por uno o más polígonos definidos por el administrador. */
    POLIGONO,
    /** Aún no hay una zona válida configurada; no se permiten domicilios. */
    NO_CONFIGURADA
}

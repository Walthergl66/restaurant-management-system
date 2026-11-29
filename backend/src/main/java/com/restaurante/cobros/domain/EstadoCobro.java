package com.restaurante.cobros.domain;

/** Estado del cobro de un pedido de la app. */
public enum EstadoCobro {
    /** El repartidor cobró el efectivo contra entrega y aún no lo entregó al cajero. */
    POR_RENDIR,
    /** Cobrado y registrado como ingreso de la caja. */
    PAGADO
}

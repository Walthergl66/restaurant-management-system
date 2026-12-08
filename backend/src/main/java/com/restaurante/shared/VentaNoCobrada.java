package com.restaurante.shared;

import java.math.BigDecimal;
import java.time.Instant;

/** Pedido que pasó un día sin cobrarse; viaja entre módulos para auditarlo y cerrar su cuenta. */
public record VentaNoCobrada(String origen, String codigo, BigDecimal total, Instant creadoAt, Long cuentaId) {
}

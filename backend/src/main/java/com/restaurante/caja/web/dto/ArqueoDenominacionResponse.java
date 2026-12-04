package com.restaurante.caja.web.dto;

import com.restaurante.caja.domain.ArqueoDenominacion;

import java.math.BigDecimal;

public record ArqueoDenominacionResponse(String tipo, BigDecimal valorNominal, Integer cantidad, BigDecimal subtotal) {
    public static ArqueoDenominacionResponse from(ArqueoDenominacion d) {
        return new ArqueoDenominacionResponse(d.getTipo(), d.getValorNominal().getAmount(), d.getCantidad(), d.getSubtotal().getAmount());
    }
}

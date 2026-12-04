package com.restaurante.caja.web.dto;

import com.restaurante.caja.domain.ArqueoCaja;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record ArqueoResponse(
        Long id,
        Long cajaId,
        String usuario,
        String metodoConteo,
        BigDecimal efectivoEsperado,
        BigDecimal efectivoContado,
        BigDecimal diferencia,
        String resultado,
        String observaciones,
        Instant createdAt,
        List<ArqueoDenominacionResponse> denominaciones
) {
    public static ArqueoResponse from(ArqueoCaja a) {
        return new ArqueoResponse(
                a.getId(), a.getCajaId(), a.getUsuario(), a.getMetodoConteo(),
                a.getEfectivoEsperado().getAmount(), a.getEfectivoContado().getAmount(),
                a.getDiferencia().getAmount(), a.getResultado(), a.getObservaciones(),
                a.getCreatedAt(),
                a.getDenominaciones().stream().map(ArqueoDenominacionResponse::from).toList()
        );
    }
}

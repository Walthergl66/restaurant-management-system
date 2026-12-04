package com.restaurante.comandas.web.dto;

import com.restaurante.comandas.domain.ReimpresionComanda;

import java.time.Instant;

public record ReimpresionResponse(
        Long id,
        Long comandaId,
        Integer numeroComanda,
        String pedidoCodigo,
        String solicitadoPor,
        String rolSolicitante,
        String motivo,
        Long outboxEventoId,
        String estadoProcesamiento,
        String error,
        Instant procesadaAt,
        Instant createdAt
) {
    public static ReimpresionResponse from(ReimpresionComanda r) {
        return new ReimpresionResponse(r.getId(), r.getComandaId(), r.getNumeroComanda(), r.getPedidoCodigo(),
                r.getSolicitadoPor(), r.getRolSolicitante(), r.getMotivo(), r.getOutboxEventoId(),
                r.getEstadoProcesamiento(), r.getError(), r.getProcesadaAt(), r.getCreatedAt());
    }
}

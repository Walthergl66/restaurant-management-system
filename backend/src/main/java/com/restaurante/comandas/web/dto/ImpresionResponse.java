package com.restaurante.comandas.web.dto;

import com.restaurante.comandas.application.GeneradorComandas;
import com.restaurante.shared.outbox.EventoOutbox;

import java.time.Instant;
import java.util.List;

/**
 * Orden de impresión pendiente para el agente local (opción 1 del plan §4). Trae el contenido
 * del ticket; si la comanda ya no existe, esos campos quedan nulos.
 */
public record ImpresionResponse(
        Long id,
        String pedidoCodigo,
        Integer numeroComanda,
        Long areaId,
        String areaNombre,
        String evento,
        int intentos,
        Instant creadaAt,
        /** "ORDEN" o "CANCELACION". */
        String tipo,
        /** "SALON" o "APP". */
        String canal,
        Integer mesaNumero,
        /** "RETIRAR" o "DOMICILIO" en pedidos de la app. */
        String entrega,
        /** {@code true} si la orden se creó al reimprimir la comanda. */
        boolean reimpresion,
        List<ComandaResponse.ComandaLineaResponse> lineas) {

    public static ImpresionResponse from(EventoOutbox evento, ComandaResponse comanda) {
        return new ImpresionResponse(
                evento.getId(),
                evento.getPedidoCodigo(),
                evento.getNumeroComanda(),
                evento.getAreaId(),
                evento.getAreaNombre(),
                evento.getEvento(),
                evento.getIntentos(),
                evento.getCreadaAt(),
                comanda == null ? null : comanda.tipo(),
                comanda == null ? null : comanda.canal(),
                comanda == null ? null : comanda.mesaNumero(),
                comanda == null ? null : comanda.entrega(),
                GeneradorComandas.EVENTO_REIMPRESION.equals(evento.getEvento()),
                comanda == null ? null : comanda.lineas());
    }
}

package com.restaurante.cobros;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

/**
 * API pública del módulo de cobros para el reparto: lo que el repartidor cobra contra entrega y lo que debe rendir
 * al cajero. Vive en el paquete raíz para respetar las fronteras de Spring Modulith.
 */
public interface CobrosPedidoApp {

    /**
     * Exige que el pedido se pueda entregar en cuanto a su pago: una transferencia debe estar verificada en caja
     * antes de que un repartidor lo asigne o lo entregue. El efectivo no exige nada (se cobra en la puerta).
     * Lanza {@code BusinessRuleException} (422) si no se cumple.
     */
    void validarEntregable(Long pedidoClienteId);

    /** Igual que {@link #validarEntregable(Long)} pero sin lanzar: {@code true} si el pedido se puede entregar ya. */
    boolean esEntregable(Long pedidoClienteId);

    /** Efectivo que el repartidor debe cobrar al entregar el pedido, o vacío si no hay cobro en la puerta. */
    Optional<BigDecimal> montoContraEntrega(Long pedidoClienteId);

    /**
     * El repartidor entregó el pedido: si se paga en efectivo, registra lo cobrado contra entrega como
     * {@code POR_RENDIR} a su nombre (el cajero lo marcará pagado al recibir el dinero). Idempotente; no hace
     * nada si el pedido no es de efectivo.
     */
    void registrarCobroContraEntrega(Long pedidoClienteId, Long repartidorId, String repartidorUsername);

    /** Efectivo que ese repartidor cobró y aún no entregó al cajero. */
    EfectivoPorRendir efectivoPorRendir(String repartidorUsername);

    /**
     * Cobros de pedidos de la app ya pagados (cobrados en caja, o efectivo contra entrega ya recibido por el cajero) entre
     * dos instantes, para las ventas y las finanzas. Un efectivo aún por rendir no cuenta: el dinero no ha llegado a la caja.
     */
    List<CobroPagado> cobrosPagadosEnPeriodo(Instant desde, Instant hasta);

    /** Un cobro pagado: lo realmente recibido, su método y cuándo se pagó. */
    record CobroPagado(Long pedidoClienteId, String metodo, BigDecimal monto, Instant fecha) {
    }

    /** Un cobro en efectivo pendiente de rendir. */
    record CobroPorRendir(Long cobroId, Long pedidoClienteId, String codigo, BigDecimal monto, Instant cobradoAt) {
    }

    /** Total y detalle del efectivo que un repartidor debe al cajero. */
    record EfectivoPorRendir(String cobradoPor, BigDecimal total, List<CobroPorRendir> cobros) {
    }
}

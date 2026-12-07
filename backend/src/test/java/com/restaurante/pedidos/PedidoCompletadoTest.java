package com.restaurante.pedidos;

import com.restaurante.pedidos.domain.EstadoPedido;
import com.restaurante.pedidos.domain.Pedido;
import com.restaurante.shared.domain.Money;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Regla de completado: entregado Y cobrado; completadoAt = el último de los dos instantes, fijado una vez. */
class PedidoCompletadoTest {

    private static final Instant T1 = Instant.parse("2026-01-01T10:00:00Z");
    private static final Instant T2 = Instant.parse("2026-01-01T10:05:00Z");
    private static final Instant T3 = Instant.parse("2026-01-01T10:10:00Z");

    private Pedido confirmado() {
        Pedido pedido = new Pedido("C-" + System.nanoTime(), 1L, null);
        pedido.agregarLinea(10L, "Producto", Money.of("5.00"), 1, Set.of(), Set.of(), null);
        pedido.confirmar();
        return pedido;
    }

    private Pedido listo() {
        Pedido pedido = confirmado();
        pedido.marcarEnPreparacion();
        pedido.marcarListo();
        return pedido;
    }

    @Test
    void entregarSinCobroNoCompleta() {
        Pedido pedido = listo();

        assertFalse(pedido.entregar(T1));

        assertEquals(EstadoPedido.ENTREGADO, pedido.getEstado());
        assertNull(pedido.getCompletadoAt());
        assertFalse(pedido.isCobrado());
    }

    @Test
    void cobrarListoLoEntregaYCompleta() {
        Pedido pedido = listo();

        assertTrue(pedido.marcarCobrado(T1));

        assertEquals(EstadoPedido.ENTREGADO, pedido.getEstado());
        assertEquals(T1, pedido.getCompletadoAt());
        assertTrue(pedido.isCobrado());
    }

    @Test
    void cobrarEnPreparacionNoEntrega() {
        Pedido pedido = confirmado();
        pedido.marcarEnPreparacion();

        assertFalse(pedido.marcarCobrado(T1));

        assertEquals(EstadoPedido.EN_PREPARACION, pedido.getEstado());
        assertNull(pedido.getCompletadoAt());
        assertTrue(pedido.isCobrado());
    }

    @Test
    void entregarDespuesDeCobroCompletaConInstanteDeEntrega() {
        Pedido pedido = confirmado();
        pedido.marcarEnPreparacion();
        pedido.marcarCobrado(T1);
        pedido.marcarListo();

        assertTrue(pedido.entregar(T2));

        assertEquals(T2, pedido.getCompletadoAt());
    }

    @Test
    void reintentosNoRecompletan() {
        Pedido pedido = listo();
        pedido.marcarCobrado(T1);

        assertFalse(pedido.entregar(T3));
        assertFalse(pedido.marcarCobrado(T3));

        assertEquals(T1, pedido.getCompletadoAt());
    }

    @Test
    void entregadoAntesDelCobroCompletaConInstanteDelCobro() {
        Pedido pedido = listo();
        assertFalse(pedido.entregar(T1));

        assertTrue(pedido.marcarCobrado(T2));

        assertEquals(T2, pedido.getCompletadoAt());
    }

    @Test
    void entregadoSinEntregadoAtSeCompletaAlCobrar() {
        // Pedido entregado antes de existir la columna entregado_at (dato anterior).
        Pedido pedido = listo();
        pedido.entregar(T1);
        ReflectionTestUtils.setField(pedido, "entregadoAt", null);

        assertTrue(pedido.marcarCobrado(T2));

        assertEquals(EstadoPedido.ENTREGADO, pedido.getEstado());
        assertEquals(T2, pedido.getCompletadoAt());
    }
}

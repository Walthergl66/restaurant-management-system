package com.restaurante.clientes;

import com.restaurante.clientes.domain.PedidoCliente;
import com.restaurante.clientes.domain.PedidoClienteLinea;
import com.restaurante.shared.domain.Money;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Un pedido de la app se completa al estar entregado Y cobrado, lo que ocurra al final. */
class PedidoClienteCompletadoTest {

    private static final Instant T0 = Instant.parse("2026-12-07T15:00:00Z");
    private static final Instant T1 = T0.plusSeconds(60);
    private static final Instant T2 = T0.plusSeconds(120);

    private PedidoCliente listoRetiro() {
        PedidoCliente pedido = new PedidoCliente("APP-C1", 1L, "TRANSFERENCIA", "RETIRAR", null, "idem-c1");
        pedido.agregarLinea(new PedidoClienteLinea(10L, "Hamburguesa", Money.of("5.00"), 1, null));
        pedido.confirmar("idem-c1", Money.ZERO);
        pedido.marcarEnPreparacion();
        pedido.marcarListo();
        return pedido;
    }

    @Test
    void cobradoAntesDeEntregarSeCompletaAlCobrarYLaEntregaNoLoMueve() {
        PedidoCliente pedido = listoRetiro();

        assertTrue(pedido.marcarCobrado(T0));
        assertEquals(T0, pedido.getCompletadoAt());
        assertFalse(pedido.entregarEnMostrador(T1));

        assertEquals(T0, pedido.getCompletadoAt());
        assertEquals(T1, pedido.getEntregadoAt());
    }

    @Test
    void entregadoSinCobroNoCompleta() {
        PedidoCliente pedido = listoRetiro();

        assertFalse(pedido.entregarEnMostrador(T0));

        assertNull(pedido.getCompletadoAt());
        assertEquals(T0, pedido.getEntregadoAt());
    }

    @Test
    void cobrarDespuesDeEntregarCompletaConElInstanteDelCobro() {
        PedidoCliente pedido = listoRetiro();
        pedido.entregarEnMostrador(T0);

        assertTrue(pedido.marcarCobrado(T1));

        assertEquals(T1, pedido.getCompletadoAt());
    }

    @Test
    void cobroRepetidoNoRecompleta() {
        PedidoCliente pedido = listoRetiro();
        pedido.entregarEnMostrador(T0);
        pedido.marcarCobrado(T1);

        assertFalse(pedido.marcarCobrado(T2));
        assertFalse(pedido.entregarEnMostrador(T2));

        assertEquals(T1, pedido.getCompletadoAt());
        assertEquals(T0, pedido.getEntregadoAt());
    }

    @Test
    void cobrarNoEntregaElPedido() {
        PedidoCliente pedido = listoRetiro();
        pedido.marcarCobrado(T0);

        assertEquals(com.restaurante.clientes.domain.EstadoPedidoCliente.LISTO, pedido.getEstado());
    }

    @Test
    void entregadoSinEntregadoAtSeCompletaAlCobrar() {
        // Pedido entregado antes de existir la columna entregado_at (dato anterior).
        PedidoCliente pedido = listoRetiro();
        pedido.entregarEnMostrador(T0);
        ReflectionTestUtils.setField(pedido, "entregadoAt", null);

        assertTrue(pedido.marcarCobrado(T1));

        assertEquals(T1, pedido.getEntregadoAt());
        assertEquals(T1, pedido.getCompletadoAt());
    }
}

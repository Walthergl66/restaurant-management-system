package com.restaurante.clientes.domain;

import com.restaurante.shared.domain.Money;
import com.restaurante.shared.domain.exception.BusinessRuleException;
import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Domicilio: despacho ("enviado para entrega"), PIN de entrega de 4 dígitos y entrega por el repartidor.
 * El retiro no usa nada de esto.
 */
class PedidoClienteDomicilioTest {

    private PedidoCliente confirmado(String metodoEntrega) {
        PedidoCliente pedido = new PedidoCliente("APP-D", 1L, "EFECTIVO", metodoEntrega,
                "DOMICILIO".equals(metodoEntrega) ? 5L : null, "idem-d");
        pedido.agregarLinea(new PedidoClienteLinea(10L, "Hamburguesa", Money.of("5.00"), 1, null));
        pedido.confirmar("idem-d", Money.of("1.50"));
        return pedido;
    }

    private PedidoCliente listo(String metodoEntrega) {
        PedidoCliente pedido = confirmado(metodoEntrega);
        pedido.marcarEnPreparacion();
        pedido.marcarListo();
        return pedido;
    }

    // ---- PIN ----

    @Test
    void confirmarUnDomicilioGeneraUnPinDeCuatroDigitos() {
        PedidoCliente pedido = confirmado("DOMICILIO");

        assertNotNull(pedido.getPinEntrega());
        assertTrue(pedido.getPinEntrega().matches("\\d{4}"), "PIN: " + pedido.getPinEntrega());
        assertEquals(0, pedido.getIntentosPin());
    }

    @Test
    void unRetiroNoTienePin() {
        assertNull(confirmado("RETIRAR").getPinEntrega());
    }

    @Test
    void reintentarLaConfirmacionNoCambiaElPin() {
        PedidoCliente pedido = confirmado("DOMICILIO");
        String pin = pedido.getPinEntrega();

        pedido.confirmar("idem-d", Money.of("1.50"));

        assertEquals(pin, pedido.getPinEntrega());
    }

    @Test
    void restablecerElPinGeneraUnoNuevoYReiniciaLosIntentos() {
        PedidoCliente pedido = listo("DOMICILIO");
        pedido.restablecerPin();

        assertTrue(pedido.getPinEntrega().matches("\\d{4}"));
        assertEquals(0, pedido.getIntentosPin());
        assertFalse(pedido.pinBloqueado());
    }

    @Test
    void unRetiroNoPuedeRestablecerPin() {
        PedidoCliente pedido = listo("RETIRAR");
        assertThrows(BusinessRuleException.class, pedido::restablecerPin);
    }

    @Test
    void elTopeDeIntentosEsCinco() {
        assertEquals(5, PedidoCliente.MAX_INTENTOS_PIN);
    }

    // ---- despacho ----

    @Test
    void despacharUnDomicilioListoLoPasaAEnviado() {
        PedidoCliente pedido = listo("DOMICILIO");
        pedido.despachar();
        assertEquals(EstadoPedidoCliente.ENVIADO, pedido.getEstado());
    }

    @Test
    void despacharDosVecesNoFalla() {
        PedidoCliente pedido = listo("DOMICILIO");
        pedido.despachar();
        pedido.despachar();
        assertEquals(EstadoPedidoCliente.ENVIADO, pedido.getEstado());
    }

    @Test
    void noSeDespachaUnPedidoQueAunNoEstaListo() {
        PedidoCliente pedido = confirmado("DOMICILIO");

        assertThrows(BusinessRuleException.class, pedido::despachar);
        assertEquals(EstadoPedidoCliente.CONFIRMADO, pedido.getEstado());
    }

    @Test
    void unRetiroNoSeDespacha() {
        PedidoCliente pedido = listo("RETIRAR");
        BusinessRuleException error = assertThrows(BusinessRuleException.class, pedido::despachar);
        assertEquals("Solo un pedido a domicilio se envía para entrega", error.getMessage());
    }

    @Test
    void unaRepeticionTardiaDeLaCocinaNoRompeUnPedidoEnviado() {
        PedidoCliente pedido = listo("DOMICILIO");
        pedido.despachar();

        pedido.marcarEnPreparacion();
        pedido.marcarListo();

        assertEquals(EstadoPedidoCliente.ENVIADO, pedido.getEstado());
    }

    // ---- entrega por el repartidor ----

    @Test
    void elRepartidorEntregaUnPedidoEnviado() {
        PedidoCliente pedido = listo("DOMICILIO");
        pedido.despachar();
        pedido.entregarPorRepartidor(Instant.now());
        assertEquals(EstadoPedidoCliente.ENTREGADO, pedido.getEstado());
    }

    @Test
    void elAdministradorPuedeAsignarUnPedidoListoSinDespacharYSeEntregaIgual() {
        PedidoCliente pedido = listo("DOMICILIO");
        pedido.entregarPorRepartidor(Instant.now());
        assertEquals(EstadoPedidoCliente.ENTREGADO, pedido.getEstado());
    }

    @Test
    void entregarDosVecesNoFalla() {
        PedidoCliente pedido = listo("DOMICILIO");
        pedido.entregarPorRepartidor(Instant.now());
        pedido.entregarPorRepartidor(Instant.now());
        assertEquals(EstadoPedidoCliente.ENTREGADO, pedido.getEstado());
    }

    @Test
    void noSeEntregaUnPedidoQueAunSePrepara() {
        PedidoCliente pedido = confirmado("DOMICILIO");
        pedido.marcarEnPreparacion();

        assertThrows(BusinessRuleException.class, () -> pedido.entregarPorRepartidor(Instant.now()));
        assertEquals(EstadoPedidoCliente.EN_PREPARACION, pedido.getEstado());
    }

    @Test
    void unRetiroNoLoEntregaElRepartidor() {
        PedidoCliente pedido = listo("RETIRAR");
        assertThrows(BusinessRuleException.class, () -> pedido.entregarPorRepartidor(Instant.now()));
    }

    @Test
    void elMostradorSigueEntregandoElRetiro() {
        PedidoCliente pedido = listo("RETIRAR");
        pedido.entregarEnMostrador(Instant.now());
        assertEquals(EstadoPedidoCliente.ENTREGADO, pedido.getEstado());
    }
}

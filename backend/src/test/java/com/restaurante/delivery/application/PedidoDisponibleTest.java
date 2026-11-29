package com.restaurante.delivery.application;

import com.restaurante.clientes.PedidoDomicilioSPI;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/** Lo que ve el repartidor antes de tomar un pedido: solo el primer nombre y sin teléfono ni referencia. */
class PedidoDisponibleTest {

    private PedidoDomicilioSPI pedido(String nombre) {
        return new PedidoDomicilioSPI(7L, "APP-7", "ENVIADO", "DOMICILIO", nombre, 3L,
                "Av. Siempre Viva 742", "0999999999", "portón negro",
                new BigDecimal("-0.19"), new BigDecimal("-78.48"));
    }

    @Test
    void soloMuestraElPrimerNombre() {
        assertEquals("María", PedidoDisponible.de(pedido("María Fernanda Pérez Loor")).clienteNombre());
        assertEquals("Juan", PedidoDisponible.de(pedido("  Juan   Pérez ")).clienteNombre());
    }

    @Test
    void sinNombreNoFalla() {
        assertNull(PedidoDisponible.de(pedido(null)).clienteNombre());
        assertNull(PedidoDisponible.de(pedido("   ")).clienteNombre());
    }

    @Test
    void conservaLoNecesarioParaDecidir() {
        PedidoDisponible d = PedidoDisponible.de(pedido("Ana Gómez"));
        assertEquals(7L, d.pedidoClienteId());
        assertEquals("APP-7", d.codigo());
        assertEquals("Av. Siempre Viva 742", d.direccion());
        assertEquals(new BigDecimal("-0.19"), d.lat());
    }
}

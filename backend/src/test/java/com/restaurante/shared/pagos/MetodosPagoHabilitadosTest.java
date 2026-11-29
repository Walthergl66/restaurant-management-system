package com.restaurante.shared.pagos;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Métodos de pago habilitados: hoy efectivo y transferencia; la tarjeta queda para la pasarela. */
class MetodosPagoHabilitadosTest {

    @Test
    void leeLaListaSinImportarMayusculasNiEspacios() {
        assertEquals(List.of("EFECTIVO", "TRANSFERENCIA"), new MetodosPagoHabilitados(" efectivo , Transferencia ").nombres());
    }

    @Test
    void laTarjetaYOtroNoEstanHabilitadosPorDefecto() {
        MetodosPagoHabilitados metodos = new MetodosPagoHabilitados("EFECTIVO,TRANSFERENCIA");
        assertTrue(metodos.estaHabilitado("EFECTIVO"));
        assertTrue(metodos.estaHabilitado("transferencia"));
        assertFalse(metodos.estaHabilitado("TARJETA"));
        assertFalse(metodos.estaHabilitado("OTRO"));
        assertFalse(metodos.estaHabilitado(null));
    }

    @Test
    void alHabilitarLaTarjetaDejaDeRechazarse() {
        assertTrue(new MetodosPagoHabilitados("EFECTIVO,TRANSFERENCIA,TARJETA").estaHabilitado("TARJETA"));
    }

    @Test
    void ignoraEntradasVaciasYDuplicados() {
        assertEquals(List.of("EFECTIVO"), new MetodosPagoHabilitados("EFECTIVO,,EFECTIVO, ").nombres());
    }

    @Test
    void unNombreDesconocidoDetieneElArranqueEnLugarDeCallarse() {
        assertThrows(IllegalStateException.class, () -> new MetodosPagoHabilitados("EFECTIVO,CHEQUE"));
    }

    @Test
    void sinNingunMetodoDetieneElArranque() {
        assertThrows(IllegalStateException.class, () -> new MetodosPagoHabilitados(" , "));
    }
}

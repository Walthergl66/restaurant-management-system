package com.restaurante.delivery.domain;

import com.restaurante.shared.domain.exception.BusinessRuleException;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** Radio máximo de entrega: exige la ubicación del restaurante y cambia la modalidad a RADIO. */
class ConfigRestauranteRadioTest {

    private ConfigRestaurante conUbicacion() {
        ConfigRestaurante config = new ConfigRestaurante("Av. Principal 1");
        config.fijarCoordenadasManual(new BigDecimal("-0.180653"), new BigDecimal("-78.467834"));
        return config;
    }

    @Test
    void sinConfigurarNoHayRadio() {
        ConfigRestaurante config = conUbicacion();
        assertNull(config.getRadioMaxKm());
        assertEquals(TipoCobertura.NO_CONFIGURADA, config.getTipoCobertura());
    }

    @Test
    void fijaElRadioConDosDecimalesYModoRadio() {
        ConfigRestaurante config = conUbicacion();
        config.fijarRadio(new BigDecimal("5.456"));
        assertEquals(new BigDecimal("5.46"), config.getRadioMaxKm());
        assertEquals(TipoCobertura.RADIO, config.getTipoCobertura());
    }

    @Test
    void nuloQuitaElRadioYDejaCoberturaNoConfigurada() {
        ConfigRestaurante config = conUbicacion();
        config.fijarRadio(new BigDecimal("5"));
        config.fijarRadio(null);
        assertNull(config.getRadioMaxKm());
        assertEquals(TipoCobertura.NO_CONFIGURADA, config.getTipoCobertura());
    }

    @Test
    void elRadioDebeSerPositivoYRazonable() {
        ConfigRestaurante config = conUbicacion();
        assertThrows(BusinessRuleException.class, () -> config.fijarRadio(BigDecimal.ZERO));
        assertThrows(BusinessRuleException.class, () -> config.fijarRadio(new BigDecimal("-3")));
        assertThrows(BusinessRuleException.class, () -> config.fijarRadio(new BigDecimal("500.01")));
        config.fijarRadio(new BigDecimal("500"));
        assertEquals(new BigDecimal("500.00"), config.getRadioMaxKm());
    }

    @Test
    void noSePuedeFijarElRadioSinLaUbicacionDelRestaurante() {
        ConfigRestaurante sinCoordenadas = new ConfigRestaurante("Av. Principal 1");
        BusinessRuleException error = assertThrows(BusinessRuleException.class,
                () -> sinCoordenadas.fijarRadio(new BigDecimal("5")));
        assertEquals("Primero marca la ubicación del restaurante en el mapa", error.getMessage());
    }

    @Test
    void quitarElRadioNoExigeUbicacion() {
        new ConfigRestaurante("Av. Principal 1").fijarRadio(null);
    }
}

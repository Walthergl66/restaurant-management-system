package com.restaurante.delivery.application;

import com.restaurante.clientes.CoberturaDomicilio;
import com.restaurante.clientes.CoberturaDomicilio.EvaluacionCobertura;
import com.restaurante.delivery.domain.ConfigRestaurante;
import com.restaurante.delivery.domain.TipoCobertura;
import com.restaurante.delivery.infrastructure.ConfigRestauranteRepository;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

/** Evaluación de cobertura contra la configuración del restaurante. */
class CoberturaDomicilioServiceTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private static BigDecimal d(String valor) { return new BigDecimal(valor); }

    private CoberturaDomicilioService servicioCon(ConfigRestaurante config) {
        ConfigRestauranteRepository repo = Mockito.mock(ConfigRestauranteRepository.class);
        Mockito.when(repo.findFirstByOrderByIdAsc()).thenReturn(Optional.ofNullable(config));
        return new CoberturaDomicilioService(repo, MAPPER, d("1.50"));
    }

    private ConfigRestaurante restaurante(String radioKm) {
        ConfigRestaurante config = new ConfigRestaurante("Av. Principal 1");
        config.fijarCoordenadasManual(d("-0.180653"), d("-78.467834"));
        if (radioKm != null) config.configurarRadio(d(radioKm));
        return config;
    }

    @Test
    void sinCoberturaConfiguradaSeRechaza() {
        CoberturaDomicilioService servicio = servicioCon(restaurante(null));
        EvaluacionCobertura r = servicio.evaluar(d("10"), d("10"));
        assertFalse(r.available());
        assertEquals(CoberturaDomicilio.COVERAGE_NOT_CONFIGURED, r.reason());
    }

    @Test
    void coberturaDesactivadaRechaza() {
        ConfigRestaurante config = restaurante(null);
        config.desactivarEntregas();
        EvaluacionCobertura r = servicioCon(config).evaluar(d("-0.160653"), d("-78.467834"));
        assertFalse(r.available());
        assertEquals(CoberturaDomicilio.DELIVERY_DISABLED, r.reason());
    }

    @Test
    void conRadioUnPuntoCercanoEstaDentro() {
        EvaluacionCobertura r = servicioCon(restaurante("5")).evaluar(d("-0.160653"), d("-78.467834"));
        assertTrue(r.available());
        assertEquals(CoberturaDomicilio.WITHIN_COVERAGE, r.reason());
        assertNotNull(r.distanciaKm());
        assertTrue(r.distanciaKm().compareTo(d("2.0")) > 0 && r.distanciaKm().compareTo(d("2.4")) < 0);
    }

    @Test
    void conRadioUnPuntoLejanoQuedaFuera() {
        EvaluacionCobertura r = servicioCon(restaurante("5")).evaluar(d("-0.080653"), d("-78.467834"));
        assertFalse(r.available());
        assertEquals(CoberturaDomicilio.OUTSIDE_COVERAGE, r.reason());
    }

    @Test
    void conRadioSinPuntoEsUbicacionInvalida() {
        EvaluacionCobertura r = servicioCon(restaurante("5")).evaluar(null, null);
        assertFalse(r.available());
        assertEquals(CoberturaDomicilio.INVALID_LOCATION, r.reason());
    }

    @Test
    void elLimiteExactoCuentaComoDentro() {
        CoberturaDomicilioService servicio = servicioCon(restaurante("5"));
        BigDecimal distancia = servicio.evaluar(d("-0.135693"), d("-78.467834")).distanciaKm();
        ConfigRestaurante exacto = restaurante(distancia.toPlainString());
        assertTrue(servicioCon(exacto).evaluar(d("-0.135693"), d("-78.467834")).available());
    }

    @Test
    void condicionesReflejanLaModalidad() {
        CoberturaDomicilioService.CondicionesEntrega sinZona = servicioCon(restaurante(null)).condiciones();
        assertEquals(0, d("1.50").compareTo(sinZona.recargoDomicilio()));
        assertFalse(sinZona.entregasHabilitadas());
        assertEquals("NO_CONFIGURADA", sinZona.tipoCobertura());

        CoberturaDomicilioService.CondicionesEntrega conZona = servicioCon(restaurante("7.5")).condiciones();
        assertTrue(conZona.entregasHabilitadas());
        assertEquals("RADIO", conZona.tipoCobertura());
        assertEquals(0, d("7.5").compareTo(conZona.radioKm()));
    }
}

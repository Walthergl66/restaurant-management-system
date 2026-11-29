package com.restaurante.delivery.application;

import com.restaurante.clientes.CoberturaDomicilio.EvaluacionCobertura;
import com.restaurante.delivery.domain.ConfigRestaurante;
import com.restaurante.delivery.infrastructure.ConfigRestauranteRepository;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Evaluación de un punto contra la zona de entrega que define el administrador. */
class CoberturaDomicilioServiceTest {

    private static BigDecimal d(String valor) {
        return new BigDecimal(valor);
    }

    private CoberturaDomicilioService servicioCon(ConfigRestaurante config) {
        ConfigRestauranteRepository repo = Mockito.mock(ConfigRestauranteRepository.class);
        Mockito.when(repo.findFirstByOrderByIdAsc()).thenReturn(Optional.ofNullable(config));
        return new CoberturaDomicilioService(repo, d("1.50"));
    }

    private ConfigRestaurante restaurante(String radioKm) {
        ConfigRestaurante config = new ConfigRestaurante("Av. Principal 1");
        config.fijarCoordenadasManual(d("-0.180653"), d("-78.467834"));
        if (radioKm != null) {
            config.fijarRadio(d(radioKm));
        }
        return config;
    }

    @Test
    void sinRadioTodoPuntoEstaDentroYNoSeExigeUbicacion() {
        CoberturaDomicilioService servicio = servicioCon(restaurante(null));

        EvaluacionCobertura conPunto = servicio.evaluar(d("10"), d("10"));
        EvaluacionCobertura sinPunto = servicio.evaluar(null, null);

        assertFalse(conPunto.activa());
        assertTrue(conPunto.dentro());
        assertTrue(sinPunto.dentro());
        assertFalse(sinPunto.sinPunto());
    }

    @Test
    void conRadioUnPuntoCercanoEstaDentro() {
        // ≈ 2,2 km al norte del restaurante
        EvaluacionCobertura r = servicioCon(restaurante("5")).evaluar(d("-0.160653"), d("-78.467834"));

        assertTrue(r.activa());
        assertTrue(r.dentro());
        assertFalse(r.sinPunto());
        assertNotNull(r.distanciaKm());
        assertTrue(r.distanciaKm().compareTo(d("2.0")) > 0 && r.distanciaKm().compareTo(d("2.4")) < 0);
        assertEquals(0, d("5").compareTo(r.radioKm()));
    }

    @Test
    void conRadioUnPuntoLejanoQuedaFuera() {
        // ≈ 11 km al norte
        EvaluacionCobertura r = servicioCon(restaurante("5")).evaluar(d("-0.080653"), d("-78.467834"));

        assertTrue(r.activa());
        assertFalse(r.dentro());
        assertFalse(r.sinPunto());
        assertTrue(r.distanciaKm().compareTo(d("5")) > 0);
    }

    @Test
    void conRadioSinPuntoNoSePuedeMedirYSeRechaza() {
        EvaluacionCobertura r = servicioCon(restaurante("5")).evaluar(null, null);

        assertTrue(r.activa());
        assertFalse(r.dentro());
        assertTrue(r.sinPunto());
        assertNull(r.distanciaKm());
    }

    @Test
    void elLimiteExactoCuentaComoDentro() {
        CoberturaDomicilioService servicio = servicioCon(restaurante("5"));
        BigDecimal distancia = servicio.evaluar(d("-0.135693"), d("-78.467834")).distanciaKm();
        ConfigRestaurante exacto = restaurante(distancia.toPlainString());

        assertTrue(servicioCon(exacto).evaluar(d("-0.135693"), d("-78.467834")).dentro());
    }

    @Test
    void sinConfiguracionDelRestauranteNoHayLimite() {
        EvaluacionCobertura r = servicioCon(null).evaluar(null, null);
        assertFalse(r.activa());
        assertTrue(r.dentro());
    }

    @Test
    void condicionesInformanElRecargoSiempreYLaZonaSoloSiEstaActiva() {
        CoberturaDomicilioService.CondicionesEntrega sinZona = servicioCon(restaurante(null)).condiciones();
        assertEquals(0, d("1.50").compareTo(sinZona.recargoDomicilio()));
        assertNull(sinZona.radioKm());
        assertNull(sinZona.origenLat());

        CoberturaDomicilioService.CondicionesEntrega conZona = servicioCon(restaurante("7.5")).condiciones();
        assertEquals(0, d("7.5").compareTo(conZona.radioKm()));
        assertEquals(0, d("-0.180653").compareTo(conZona.origenLat()));
        assertEquals(0, d("-78.467834").compareTo(conZona.origenLng()));
    }
}

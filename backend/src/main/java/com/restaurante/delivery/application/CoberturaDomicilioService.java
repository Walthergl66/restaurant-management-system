package com.restaurante.delivery.application;

import com.restaurante.clientes.CoberturaDomicilio;
import com.restaurante.delivery.domain.ConfigRestaurante;
import com.restaurante.delivery.domain.Distancia;
import com.restaurante.delivery.infrastructure.ConfigRestauranteRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

/**
 * Zona de entrega: el radio máximo y el origen (la ubicación del restaurante) los define el administrador en el
 * panel; aquí se evalúa un punto contra ellos y se publican las condiciones que necesita la app del cliente.
 */
@Service
@Transactional(readOnly = true)
public class CoberturaDomicilioService implements CoberturaDomicilio {

    private final ConfigRestauranteRepository configs;
    private final BigDecimal recargoDomicilio;

    public CoberturaDomicilioService(ConfigRestauranteRepository configs,
                                     @Value("${app.delivery.recargo-domicilio:1.50}") BigDecimal recargoDomicilio) {
        this.configs = configs;
        this.recargoDomicilio = recargoDomicilio;
    }

    @Override
    public EvaluacionCobertura evaluar(BigDecimal lat, BigDecimal lng) {
        ConfigRestaurante config = configs.findFirstByOrderByIdAsc().orElse(null);
        BigDecimal radio = config != null ? config.getRadioMaxKm() : null;
        boolean activa = radio != null && config.tieneCoordenadas();
        if (!activa) {
            return new EvaluacionCobertura(false, true, false, null, radio);
        }
        if (lat == null || lng == null) {
            return new EvaluacionCobertura(true, false, true, null, radio);
        }
        BigDecimal distancia = Distancia.kilometros(config.getLat(), config.getLng(), lat, lng);
        return new EvaluacionCobertura(true, distancia.compareTo(radio) <= 0, false, distancia, radio);
    }

    /** Lo que la app del cliente necesita saber antes de pedir: el recargo y la zona de entrega. */
    public CondicionesEntrega condiciones() {
        ConfigRestaurante config = configs.findFirstByOrderByIdAsc().orElse(null);
        BigDecimal radio = config != null ? config.getRadioMaxKm() : null;
        boolean activa = radio != null && config.tieneCoordenadas();
        return new CondicionesEntrega(
                recargoDomicilio,
                activa ? radio : null,
                activa ? config.getLat() : null,
                activa ? config.getLng() : null);
    }

    /**
     * Condiciones de entrega a domicilio. El radio y el origen solo se informan si hay una zona activa: sin límite
     * van nulos y la app no dibuja ningún círculo.
     */
    public record CondicionesEntrega(BigDecimal recargoDomicilio, BigDecimal radioKm,
                                     BigDecimal origenLat, BigDecimal origenLng) {
    }
}

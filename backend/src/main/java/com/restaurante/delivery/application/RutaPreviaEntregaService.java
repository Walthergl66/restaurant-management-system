package com.restaurante.delivery.application;

import com.restaurante.delivery.domain.Coordenada;
import com.restaurante.delivery.domain.CriterioOptimizacion;
import com.restaurante.delivery.domain.RutasNoDisponiblesException;
import com.restaurante.delivery.infrastructure.ConfigRestauranteRepository;
import com.restaurante.delivery.infrastructure.RutasService;
import com.restaurante.shared.domain.exception.BusinessRuleException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

/** Calcula una vista previa del trayecto entre el restaurante y la ubicación elegida en checkout. */
@Service
@Transactional(readOnly = true)
public class RutaPreviaEntregaService {

    private final ConfigRestauranteRepository configuraciones;
    private final RutasService rutas;
    private final CoberturaDomicilioService cobertura;

    public RutaPreviaEntregaService(ConfigRestauranteRepository configuraciones, RutasService rutas,
                                    CoberturaDomicilioService cobertura) {
        this.configuraciones = configuraciones;
        this.rutas = rutas;
        this.cobertura = cobertura;
    }

    public RutaPreviaEntrega calcular(BigDecimal destinoLat, BigDecimal destinoLng) {
        if (!cobertura.evaluar(destinoLat, destinoLng).dentro()) {
            throw new BusinessRuleException("La ubicación está fuera de la zona de entrega");
        }
        var config = configuraciones.findFirstByOrderByIdAsc()
                .orElseThrow(() -> new RutasNoDisponiblesException("La ubicación del restaurante no está configurada"));
        if (!config.tieneCoordenadas()) {
            throw new RutasNoDisponiblesException("La ubicación del restaurante no está configurada");
        }

        Coordenada origen = new Coordenada(config.getLat(), config.getLng());
        Coordenada destino = new Coordenada(destinoLat, destinoLng);
        var ruta = rutas.rutaPara(List.of(origen, destino), CriterioOptimizacion.DURACION);
        return new RutaPreviaEntrega(ruta.geometria(), ruta.distanciaM(), ruta.duracionS(),
                origen.lat(), origen.lng());
    }

    /** Geometría por carretera en formato encoded polyline, distancia/tiempo y origen del restaurante. */
    public record RutaPreviaEntrega(String geometria, int distanciaM, int duracionS,
                                    BigDecimal origenLat, BigDecimal origenLng) {
    }
}

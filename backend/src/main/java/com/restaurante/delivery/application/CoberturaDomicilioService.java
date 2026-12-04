package com.restaurante.delivery.application;

import com.restaurante.clientes.CoberturaDomicilio;
import com.restaurante.delivery.domain.ConfigRestaurante;
import com.restaurante.delivery.domain.Distancia;
import com.restaurante.delivery.domain.TipoCobertura;
import com.restaurante.delivery.infrastructure.ConfigRestauranteRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

/**
 * Zona de entrega a domicilio: evalúa si un punto está dentro de la cobertura configurada por el administrador.
 * La decisión se calcula localmente (Haversine / Point-in-Polygon), sin depender de ORS.
 */
@Service
@Transactional(readOnly = true)
public class CoberturaDomicilioService implements CoberturaDomicilio {

    private final ConfigRestauranteRepository configs;
    private final ObjectMapper objectMapper;
    private final BigDecimal recargoDomicilio;

    public CoberturaDomicilioService(ConfigRestauranteRepository configs,
                                     ObjectMapper objectMapper,
                                     @Value("${app.delivery.recargo-domicilio:1.50}") BigDecimal recargoDomicilio) {
        this.configs = configs;
        this.objectMapper = objectMapper;
        this.recargoDomicilio = recargoDomicilio;
    }

    @Override
    public EvaluacionCobertura evaluar(BigDecimal lat, BigDecimal lng) {
        ConfigRestaurante config = configs.findFirstByOrderByIdAsc().orElse(null);
        TipoCobertura tipo = config != null && config.getTipoCobertura() != null
                ? config.getTipoCobertura() : TipoCobertura.NO_CONFIGURADA;

        if (tipo == TipoCobertura.DESACTIVADA) {
            return new EvaluacionCobertura(false, DELIVERY_DISABLED,
                    "Las entregas a domicilio están desactivadas por el momento.", null, null);
        }
        if (tipo == TipoCobertura.NO_CONFIGURADA) {
            return new EvaluacionCobertura(false, COVERAGE_NOT_CONFIGURED,
                    "La zona de entrega a domicilio no está configurada.", null, null);
        }
        if (!coordenadasValidas(lat, lng)) {
            BigDecimal radio = tipo == TipoCobertura.RADIO ? config.getRadioMaxKm() : null;
            return new EvaluacionCobertura(false, INVALID_LOCATION,
                    "Selecciona una ubicación válida para verificar la cobertura.", null, radio);
        }

        if (tipo == TipoCobertura.RADIO) {
            return evaluarRadio(config, lat, lng);
        }
        if (tipo == TipoCobertura.POLIGONO) {
            return evaluarPoligonos(config, lat, lng);
        }
        return new EvaluacionCobertura(false, COVERAGE_NOT_CONFIGURED,
                "La zona de entrega a domicilio no está configurada.", null, null);
    }

    private EvaluacionCobertura evaluarRadio(ConfigRestaurante config, BigDecimal lat, BigDecimal lng) {
        BigDecimal radio = config.getRadioMaxKm();
        if (!config.tieneCoordenadas() || radio == null || radio.signum() <= 0) {
            return new EvaluacionCobertura(false, COVERAGE_NOT_CONFIGURED,
                    "La zona de entrega a domicilio no está configurada.", null, radio);
        }
        BigDecimal distancia = Distancia.kilometros(config.getLat(), config.getLng(), lat, lng);
        boolean dentro = distancia.compareTo(radio) <= 0;
        if (dentro) {
            return new EvaluacionCobertura(true, WITHIN_COVERAGE,
                    "La dirección se encuentra dentro de nuestra zona de cobertura.", distancia, radio);
        }
        return new EvaluacionCobertura(false, OUTSIDE_COVERAGE,
                "Por el momento, no realizamos entregas a esta dirección.", distancia, radio);
    }

    private EvaluacionCobertura evaluarPoligonos(ConfigRestaurante config, BigDecimal lat, BigDecimal lng) {
        List<List<double[]>> poligonos = leerPoligonos(config.getZonasGeojson());
        if (poligonos.isEmpty()) {
            return new EvaluacionCobertura(false, COVERAGE_NOT_CONFIGURED,
                    "La zona de entrega a domicilio no está configurada.", null, null);
        }
        BigDecimal distancia = config.tieneCoordenadas()
                ? Distancia.kilometros(config.getLat(), config.getLng(), lat, lng) : null;
        double pLat = lat.doubleValue();
        double pLng = lng.doubleValue();
        for (List<double[]> anillo : poligonos) {
            if (puntoEnPoligono(pLng, pLat, anillo)) {
                return new EvaluacionCobertura(true, WITHIN_COVERAGE,
                        "La dirección se encuentra dentro de nuestra zona de cobertura.", distancia, null);
            }
        }
        return new EvaluacionCobertura(false, OUTSIDE_COVERAGE,
                "Por el momento, no realizamos entregas a esta dirección.", distancia, null);
    }

    /** Lo que la app del cliente necesita saber antes de pedir: recargo y zona activa. */
    public CondicionesEntrega condiciones() {
        ConfigRestaurante config = configs.findFirstByOrderByIdAsc().orElse(null);
        TipoCobertura tipo = config != null && config.getTipoCobertura() != null
                ? config.getTipoCobertura() : TipoCobertura.NO_CONFIGURADA;
        boolean activa = tipo == TipoCobertura.RADIO || tipo == TipoCobertura.POLIGONO;
        BigDecimal radio = activa && tipo == TipoCobertura.RADIO ? config.getRadioMaxKm() : null;
        BigDecimal origenLat = activa && config.tieneCoordenadas() ? config.getLat() : null;
        BigDecimal origenLng = activa && config.tieneCoordenadas() ? config.getLng() : null;
        return new CondicionesEntrega(
                recargoDomicilio,
                tipo.name(),
                activa,
                radio,
                origenLat,
                origenLng,
                tipo == TipoCobertura.POLIGONO ? leerZonasJson(config.getZonasGeojson()) : null);
    }

    /**
     * Condiciones de entrega. {@code tipoCobertura} indica la modalidad; si no está activa, no se debe ofrecer domicilio.
     */
    public record CondicionesEntrega(BigDecimal recargoDomicilio, String tipoCobertura, boolean entregasHabilitadas,
                                     BigDecimal radioKm, BigDecimal origenLat, BigDecimal origenLng,
                                     JsonNode zonasGeojson) {
    }

    private boolean coordenadasValidas(BigDecimal lat, BigDecimal lng) {
        if (lat == null || lng == null) return false;
        double la = lat.doubleValue();
        double ln = lng.doubleValue();
        return Double.isFinite(la) && Double.isFinite(ln) && la >= -90 && la <= 90 && ln >= -180 && ln <= 180;
    }

    private List<List<double[]>> leerPoligonos(String zonasGeojson) {
        if (zonasGeojson == null || zonasGeojson.isBlank()) return List.of();
        try {
            JsonNode raiz = objectMapper.readTree(zonasGeojson);
            return ZonasCoberturaValidator.extraerPoligonos(raiz);
        } catch (Exception e) {
            return List.of();
        }
    }

    private JsonNode leerZonasJson(String zonasGeojson) {
        if (zonasGeojson == null || zonasGeojson.isBlank()) return null;
        try {
            return objectMapper.readTree(zonasGeojson);
        } catch (Exception e) {
            return null;
        }
    }

    /** Point-in-polygon por ray casting. Los puntos sobre el borde se consideran dentro. Coordenadas [lng, lat]. */
    static boolean puntoEnPoligono(double lng, double lat, List<double[]> anillo) {
        int n = anillo.size() - 1; // último = cierre
        if (n < 3) return false;
        for (int i = 0; i < n; i++) {
            double[] a = anillo.get(i);
            double[] b = anillo.get((i + 1) % n);
            if (sobreBorde(lng, lat, a[0], a[1], b[0], b[1])) return true;
        }
        boolean dentro = false;
        for (int i = 0, j = n - 1; i < n; j = i++) {
            double xi = anillo.get(i)[0], yi = anillo.get(i)[1];
            double xj = anillo.get(j)[0], yj = anillo.get(j)[1];
            boolean intersecta = ((yi > lat) != (yj > lat))
                    && (lng < (xj - xi) * (lat - yi) / ((yj - yi) == 0 ? 1e-20 : (yj - yi)) + xi);
            if (intersecta) dentro = !dentro;
        }
        return dentro;
    }

    private static boolean sobreBorde(double px, double py, double x1, double y1, double x2, double y2) {
        double cross = (py - y1) * (x2 - x1) - (px - x1) * (y2 - y1);
        if (Math.abs(cross) > 1e-10) return false;
        return px >= Math.min(x1, x2) - 1e-10 && px <= Math.max(x1, x2) + 1e-10
                && py >= Math.min(y1, y2) - 1e-10 && py <= Math.max(y1, y2) + 1e-10;
    }
}

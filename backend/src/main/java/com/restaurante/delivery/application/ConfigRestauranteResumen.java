package com.restaurante.delivery.application;

import com.restaurante.delivery.domain.ConfigRestaurante;
import com.restaurante.delivery.domain.TipoCobertura;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;

/**
 * Vista de solo lectura de la configuración del restaurante para la capa web: no expone la entidad JPA.
 *
 * <p>{@code requiereSeleccionManual} es true cuando hay dirección pero no coordenadas. {@code tipoCobertura} define la
 * modalidad vigente; {@code zonasGeojson} contiene los polígonos cuando la modalidad es POLIGONO.
 */
public record ConfigRestauranteResumen(
        String direccion,
        BigDecimal lat,
        BigDecimal lng,
        String origenCoords,
        boolean tieneCoordenadas,
        boolean requiereSeleccionManual,
        BigDecimal radioMaxKm,
        String tipoCobertura,
        boolean entregasHabilitadas,
        JsonNode zonasGeojson) {

    public static ConfigRestauranteResumen de(ConfigRestaurante config, ObjectMapper objectMapper) {
        TipoCobertura tipo = config.getTipoCobertura() != null ? config.getTipoCobertura() : TipoCobertura.NO_CONFIGURADA;
        return new ConfigRestauranteResumen(
                config.getDireccion(),
                config.getLat(),
                config.getLng(),
                config.getOrigenCoords() != null ? config.getOrigenCoords().name() : null,
                config.tieneCoordenadas(),
                !config.tieneCoordenadas(),
                config.getRadioMaxKm(),
                tipo.name(),
                tipo == TipoCobertura.RADIO || tipo == TipoCobertura.POLIGONO,
                leerZonas(config.getZonasGeojson(), objectMapper));
    }

    private static JsonNode leerZonas(String zonasGeojson, ObjectMapper objectMapper) {
        if (zonasGeojson == null || zonasGeojson.isBlank()) return null;
        try {
            return objectMapper.readTree(zonasGeojson);
        } catch (Exception e) {
            return null;
        }
    }
}

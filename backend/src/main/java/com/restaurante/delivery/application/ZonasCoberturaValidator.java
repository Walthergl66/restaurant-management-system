package com.restaurante.delivery.application;

import com.restaurante.shared.domain.exception.BusinessRuleException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.List;

/**
 * Valida y normaliza zonas de cobertura en GeoJSON. Acepta FeatureCollection/Polygon/MultiPolygon con coordenadas
 * [longitud, latitud]. Rechaza polígonos abiertos, con menos de 3 vértices, autointersectados o fuera de rango.
 */
public final class ZonasCoberturaValidator {

    private ZonasCoberturaValidator() {
    }

    public static String validarYNormalizar(ObjectMapper mapper, JsonNode raiz) {
        if (raiz == null || raiz.isNull() || raiz.isMissingNode()) {
            throw new BusinessRuleException("Debes definir al menos una zona de cobertura");
        }
        List<List<double[]>> poligonos = extraerPoligonos(raiz);
        if (poligonos.isEmpty()) {
            throw new BusinessRuleException("Debes definir al menos una zona de cobertura");
        }
        for (int i = 0; i < poligonos.size(); i++) {
            validarAnillo(poligonos.get(i), i + 1);
        }
        var fc = mapper.createObjectNode();
        fc.put("type", "FeatureCollection");
        var features = fc.putArray("features");
        for (List<double[]> anillo : poligonos) {
            var feature = features.addObject();
            feature.put("type", "Feature");
            feature.set("properties", mapper.createObjectNode());
            var geometry = feature.putObject("geometry");
            geometry.put("type", "Polygon");
            var coords = geometry.putArray("coordinates");
            var ring = coords.addArray();
            for (double[] p : anillo) {
                var punto = ring.addArray();
                punto.add(p[0]);
                punto.add(p[1]);
            }
        }
        try {
            return mapper.writeValueAsString(fc);
        } catch (Exception e) {
            throw new BusinessRuleException("No se pudo guardar la zona de cobertura");
        }
    }

    public static List<List<double[]>> extraerPoligonos(JsonNode raiz) {
        if (raiz == null || raiz.isNull()) return List.of();
        String type = texto(raiz.get("type"));
        if ("FeatureCollection".equalsIgnoreCase(type)) {
            List<List<double[]>> out = new ArrayList<>();
            JsonNode features = raiz.get("features");
            if (features != null && features.isArray()) {
                for (JsonNode f : features) out.addAll(extraerPoligonos(f));
            }
            return out;
        }
        if ("Feature".equalsIgnoreCase(type)) {
            return extraerPoligonos(raiz.get("geometry"));
        }
        if ("Polygon".equalsIgnoreCase(type)) {
            return List.of(leerAnilloExterior(raiz.get("coordinates")));
        }
        if ("MultiPolygon".equalsIgnoreCase(type)) {
            List<List<double[]>> out = new ArrayList<>();
            JsonNode coords = raiz.get("coordinates");
            if (coords != null && coords.isArray()) {
                for (JsonNode poly : coords) out.add(leerAnilloExterior(poly));
            }
            return out;
        }
        throw new BusinessRuleException("El formato de zona de cobertura no es válido");
    }

    private static List<double[]> leerAnilloExterior(JsonNode coordinates) {
        if (coordinates == null || !coordinates.isArray() || coordinates.isEmpty()) {
            throw new BusinessRuleException("El polígono de cobertura no tiene coordenadas");
        }
        JsonNode anillo = coordinates.get(0);
        if (anillo == null || !anillo.isArray()) {
            throw new BusinessRuleException("El polígono de cobertura no tiene coordenadas");
        }
        List<double[]> puntos = new ArrayList<>();
        for (JsonNode p : anillo) {
            if (p == null || !p.isArray() || p.size() < 2 || !p.get(0).isNumber() || !p.get(1).isNumber()) {
                throw new BusinessRuleException("Las coordenadas de la zona deben ser [longitud, latitud]");
            }
            double lng = p.get(0).asDouble();
            double lat = p.get(1).asDouble();
            if (!Double.isFinite(lat) || !Double.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
                throw new BusinessRuleException("La zona tiene coordenadas fuera de rango");
            }
            puntos.add(new double[] {lng, lat});
        }
        return puntos;
    }

    private static void validarAnillo(List<double[]> puntos, int numero) {
        if (puntos.size() < 4) {
            throw new BusinessRuleException("La zona " + numero + " debe tener al menos 3 puntos");
        }
        double[] primero = puntos.get(0);
        double[] ultimo = puntos.get(puntos.size() - 1);
        if (!mismoPunto(primero, ultimo)) {
            throw new BusinessRuleException("La zona " + numero + " debe estar cerrada");
        }
        int unicos = puntos.size() - 1;
        if (unicos < 3) {
            throw new BusinessRuleException("La zona " + numero + " debe tener al menos 3 puntos");
        }
        for (int i = 0; i < unicos; i++) {
            for (int j = i + 1; j < unicos; j++) {
                if (mismoPunto(puntos.get(i), puntos.get(j))) {
                    throw new BusinessRuleException("La zona " + numero + " tiene puntos duplicados");
                }
            }
        }
        if (tieneAutointerseccion(puntos)) {
            throw new BusinessRuleException("La zona " + numero + " no puede cruzarse consigo misma");
        }
    }

    private static boolean mismoPunto(double[] a, double[] b) {
        return Math.abs(a[0] - b[0]) < 1e-10 && Math.abs(a[1] - b[1]) < 1e-10;
    }

    private static boolean tieneAutointerseccion(List<double[]> puntos) {
        int n = puntos.size() - 1; // excluir cierre duplicado
        for (int i = 0; i < n; i++) {
            double[] a1 = puntos.get(i);
            double[] a2 = puntos.get((i + 1) % n);
            for (int j = i + 1; j < n; j++) {
                if (Math.abs(i - j) <= 1 || (i == 0 && j == n - 1)) continue;
                double[] b1 = puntos.get(j);
                double[] b2 = puntos.get((j + 1) % n);
                if (segmentosSeIntersectan(a1, a2, b1, b2)) return true;
            }
        }
        return false;
    }

    private static boolean segmentosSeIntersectan(double[] a1, double[] a2, double[] b1, double[] b2) {
        int o1 = orientacion(a1, a2, b1);
        int o2 = orientacion(a1, a2, b2);
        int o3 = orientacion(b1, b2, a1);
        int o4 = orientacion(b1, b2, a2);
        if (o1 != o2 && o3 != o4) return true;
        if (o1 == 0 && sobreSegmento(a1, b1, a2)) return true;
        if (o2 == 0 && sobreSegmento(a1, b2, a2)) return true;
        if (o3 == 0 && sobreSegmento(b1, a1, b2)) return true;
        return o4 == 0 && sobreSegmento(b1, a2, b2);
    }

    private static int orientacion(double[] p, double[] q, double[] r) {
        double val = (q[1] - p[1]) * (r[0] - q[0]) - (q[0] - p[0]) * (r[1] - q[1]);
        if (Math.abs(val) < 1e-12) return 0;
        return val > 0 ? 1 : 2;
    }

    private static boolean sobreSegmento(double[] p, double[] q, double[] r) {
        return q[0] <= Math.max(p[0], r[0]) + 1e-12 && q[0] + 1e-12 >= Math.min(p[0], r[0])
                && q[1] <= Math.max(p[1], r[1]) + 1e-12 && q[1] + 1e-12 >= Math.min(p[1], r[1]);
    }

    private static String texto(JsonNode node) {
        return node != null && node.isString() ? node.asString() : null;
    }
}

package com.restaurante.shared.web;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import javax.sql.DataSource;
import java.sql.Connection;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/**
 * Sondas de operación para balanceadores, orquestadores y monitoreo.
 *
 * <ul>
 *   <li>{@code GET /api/health} (liveness): 200 mientras el proceso atiende HTTP. No consulta
 *       dependencias, para que una caída de PostgreSQL no provoque reinicios en cadena.</li>
 *   <li>{@code GET /api/ready} (readiness): 200 si PostgreSQL responde a {@code SELECT 1} dentro de
 *       {@code app.salud.ready-timeout-ms}; 503 si no. Sin detalles internos (host, error, versión).</li>
 * </ul>
 *
 * <p>Ambas respuestas incluyen {@code instance_id} para saber qué réplica respondió detrás de un
 * proxy. La consulta corre en un ejecutor acotado con tiempo límite: con la base caída el pool
 * puede bloquear hasta su {@code connectionTimeout}, y la sonda no debe colgarse tanto.
 */
@RestController
@RequestMapping("/api")
public class SaludController {

    private static final Logger log = LoggerFactory.getLogger(SaludController.class);

    private final DataSource dataSource;
    private final String instanceId;
    private final long readyTimeoutMs;
    private final ThreadPoolExecutor ejecutor = new ThreadPoolExecutor(
            1, 2, 30, TimeUnit.SECONDS, new ArrayBlockingQueue<>(4),
            r -> {
                Thread hilo = new Thread(r, "sonda-ready");
                hilo.setDaemon(true);
                return hilo;
            },
            new ThreadPoolExecutor.AbortPolicy());

    public SaludController(DataSource dataSource,
                           @Value("${app.instance-id}") String instanceId,
                           @Value("${app.salud.ready-timeout-ms:2000}") long readyTimeoutMs) {
        this.dataSource = dataSource;
        this.instanceId = instanceId;
        this.readyTimeoutMs = readyTimeoutMs;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return cuerpo("status", "UP");
    }

    @GetMapping("/ready")
    public ResponseEntity<Map<String, Object>> ready() {
        boolean baseDisponible = baseDeDatosResponde();
        Map<String, Object> cuerpo = cuerpo("status", baseDisponible ? "READY" : "NOT_READY");
        cuerpo.put("checks", Map.of("database", baseDisponible ? "UP" : "DOWN"));
        if (!baseDisponible) {
            log.warn("readiness fallida: database=DOWN instancia={}", instanceId);
        }
        return ResponseEntity.status(baseDisponible ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE).body(cuerpo);
    }

    private boolean baseDeDatosResponde() {
        // El hilo de la sonda hereda el contexto de log (correlationId) de la petición.
        Map<String, String> contexto = MDC.getCopyOfContextMap();
        try {
            return CompletableFuture.supplyAsync(() -> {
                        if (contexto != null) MDC.setContextMap(contexto);
                        try {
                            return consultar();
                        } finally {
                            MDC.clear();
                        }
                    }, ejecutor)
                    .get(readyTimeoutMs, TimeUnit.MILLISECONDS);
        } catch (Exception e) {
            // Tiempo agotado, ejecutor saturado o error de conexión: se trata igual (no listo).
            log.debug("readiness: {}", e.getClass().getSimpleName());
            return false;
        }
    }

    private boolean consultar() {
        try (Connection conexion = dataSource.getConnection();
             var sentencia = conexion.createStatement()) {
            sentencia.setQueryTimeout((int) Math.max(1, readyTimeoutMs / 1000));
            return sentencia.execute("SELECT 1");
        } catch (Exception e) {
            return false;
        }
    }

    private Map<String, Object> cuerpo(String clave, String estado) {
        Map<String, Object> cuerpo = new LinkedHashMap<>();
        cuerpo.put(clave, estado);
        cuerpo.put("instance_id", instanceId);
        cuerpo.put("timestamp", Instant.now().toString());
        return cuerpo;
    }
}

package com.restaurante.shared.infrastructure;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Identificador de correlación por petición (encabezado {@code X-Correlation-ID}).
 *
 * <p>Si el cliente o el proxy envían un identificador válido se reutiliza; si no, se
 * genera un UUID. Se guarda en el MDC como {@code correlationId} (el patrón de log lo
 * imprime en cada línea), se devuelve en la respuesta y, al terminar, se registra una
 * línea con instante, método, ruta, estado HTTP, duración e instancia. Nunca se
 * registran encabezados, cuerpos ni parámetros: pueden contener tokens o datos personales.
 *
 * <p>Se ejecuta antes que la cadena de seguridad para que también las respuestas 401/403
 * queden correlacionadas.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class CorrelationIdFilter extends OncePerRequestFilter {

    public static final String HEADER = "X-Correlation-ID";
    public static final String MDC_KEY = "correlationId";

    /** Solo se acepta un identificador corto y sin caracteres que permitan inyectar líneas en el log. */
    private static final Pattern VALIDO = Pattern.compile("[A-Za-z0-9._-]{8,64}");

    private static final Logger log = LoggerFactory.getLogger(CorrelationIdFilter.class);

    private final String instanceId;

    public CorrelationIdFilter(@Value("${app.instance-id}") String instanceId) {
        this.instanceId = instanceId;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String entrante = request.getHeader(HEADER);
        String correlationId = entrante != null && VALIDO.matcher(entrante).matches()
                ? entrante
                : UUID.randomUUID().toString();
        long inicio = System.nanoTime();
        MDC.put(MDC_KEY, correlationId);
        response.setHeader(HEADER, correlationId);
        try {
            chain.doFilter(request, response);
        } finally {
            if (request.getRequestURI().startsWith("/api/")) {
                long duracionMs = (System.nanoTime() - inicio) / 1_000_000;
                log.info("http method={} ruta={} estado={} duracion_ms={} instancia={}",
                        request.getMethod(), request.getRequestURI(), response.getStatus(), duracionMs, instanceId);
            }
            MDC.remove(MDC_KEY);
        }
    }
}

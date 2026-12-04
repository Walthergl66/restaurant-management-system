package com.restaurante.usuarios.infrastructure.security;

import com.restaurante.usuarios.PermisoCodigo;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Autenticación del agente de impresión con una clave propia, sin usuario ni sesión.
 *
 * <p>El agente local manda la clave en el encabezado {@value #ENCABEZADO}. Si coincide con
 * {@code app.impresion.agente-clave}, la petición queda autenticada como {@code agente-impresion} con
 * UNA sola autoridad ({@code comandas:ver}) y SOLO para los tres endpoints de impresión: consultar
 * pendientes y confirmar o reportar error de una orden. En cualquier otra ruta la clave no sirve.
 *
 * <p>Una clave incorrecta, ausente o configurada con menos de {@value #LONGITUD_MINIMA} caracteres no
 * autentica: la petición sigue sin credenciales y el resto de la cadena responde 401. La clave no se
 * escribe nunca en el log.
 */
@Component
public class AgenteImpresionClaveFilter extends OncePerRequestFilter {

    public static final String ENCABEZADO = "X-Agente-Clave";
    public static final int LONGITUD_MINIMA = 32;
    static final String USUARIO_AGENTE = "agente-impresion";

    private static final Pattern RUTA_PENDIENTES = Pattern.compile("^/api/v1/comandas/impresion/pendientes$");
    private static final Pattern RUTA_CONFIRMACION = Pattern.compile("^/api/v1/comandas/impresion/\\d+/(enviado|error)$");

    private static final Logger log = LoggerFactory.getLogger(AgenteImpresionClaveFilter.class);

    private final byte[] clave;

    public AgenteImpresionClaveFilter(@Value("${app.impresion.agente-clave:}") String clave) {
        String limpia = clave == null ? "" : clave.trim();
        if (!limpia.isEmpty() && limpia.length() < LONGITUD_MINIMA) {
            log.warn("AGENTE_IMPRESION_CLAVE tiene menos de {} caracteres: se ignora y el agente no podrá usarla",
                    LONGITUD_MINIMA);
            limpia = "";
        }
        this.clave = limpia.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (clave.length > 0 && esRutaDelAgente(request) && SecurityContextHolder.getContext().getAuthentication() == null) {
            String recibida = request.getHeader(ENCABEZADO);
            if (recibida != null && MessageDigest.isEqual(clave, recibida.trim().getBytes(StandardCharsets.UTF_8))) {
                SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                        USUARIO_AGENTE, null, List.of(new SimpleGrantedAuthority(PermisoCodigo.COMANDAS_VER))));
            }
        }
        chain.doFilter(request, response);
    }

    private static boolean esRutaDelAgente(HttpServletRequest request) {
        String uri = request.getRequestURI();
        String metodo = request.getMethod();
        return ("GET".equalsIgnoreCase(metodo) && RUTA_PENDIENTES.matcher(uri).matches())
                || ("POST".equalsIgnoreCase(metodo) && RUTA_CONFIRMACION.matcher(uri).matches());
    }
}

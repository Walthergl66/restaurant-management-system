package com.restaurante.usuarios.infrastructure.security;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

/** Prueba unitaria (sin Spring ni Docker) de la autenticación del agente por clave. */
class AgenteImpresionClaveFilterTest {

    private static final String CLAVE = "a".repeat(40);

    @AfterEach
    void limpiar() {
        SecurityContextHolder.clearContext();
    }

    private Authentication autenticar(String claveConfigurada, String metodo, String uri, String claveRecibida) throws Exception {
        SecurityContextHolder.clearContext();
        MockHttpServletRequest request = new MockHttpServletRequest(metodo, uri);
        if (claveRecibida != null) request.addHeader(AgenteImpresionClaveFilter.ENCABEZADO, claveRecibida);
        new AgenteImpresionClaveFilter(claveConfigurada)
                .doFilter(request, new MockHttpServletResponse(), new MockFilterChain());
        return SecurityContextHolder.getContext().getAuthentication();
    }

    @Test
    void claveCorrectaEnPendientesAutenticaConUnaSolaAutoridad() throws Exception {
        Authentication a = autenticar(CLAVE, "GET", "/api/v1/comandas/impresion/pendientes", CLAVE);
        assertNotNull(a);
        assertEquals("agente-impresion", a.getName());
        assertEquals(1, a.getAuthorities().size());
        assertEquals("comandas:ver", a.getAuthorities().iterator().next().getAuthority());
    }

    @Test
    void claveCorrectaConfirmaEnviadoYError() throws Exception {
        assertNotNull(autenticar(CLAVE, "POST", "/api/v1/comandas/impresion/12/enviado", CLAVE));
        assertNotNull(autenticar(CLAVE, "POST", "/api/v1/comandas/impresion/12/error", CLAVE));
    }

    @Test
    void laClaveNoSirveEnOtrasRutasNiConOtroMetodo() throws Exception {
        assertNull(autenticar(CLAVE, "GET", "/api/v1/comandas", CLAVE));
        assertNull(autenticar(CLAVE, "GET", "/api/v1/usuarios", CLAVE));
        assertNull(autenticar(CLAVE, "POST", "/api/v1/comandas/impresion/pendientes", CLAVE));
        assertNull(autenticar(CLAVE, "GET", "/api/v1/comandas/impresion/12/enviado", CLAVE));
        assertNull(autenticar(CLAVE, "POST", "/api/v1/comandas/impresion/abc/enviado", CLAVE));
        assertNull(autenticar(CLAVE, "POST", "/api/v1/comandas/1/reimprimir", CLAVE));
    }

    @Test
    void claveIncorrectaOAusenteNoAutentica() throws Exception {
        assertNull(autenticar(CLAVE, "GET", "/api/v1/comandas/impresion/pendientes", "b".repeat(40)));
        assertNull(autenticar(CLAVE, "GET", "/api/v1/comandas/impresion/pendientes", ""));
        assertNull(autenticar(CLAVE, "GET", "/api/v1/comandas/impresion/pendientes", null));
    }

    @Test
    void sinClaveConfiguradaOMuyCortaElEncabezadoSeIgnora() throws Exception {
        assertNull(autenticar("", "GET", "/api/v1/comandas/impresion/pendientes", ""));
        assertNull(autenticar("", "GET", "/api/v1/comandas/impresion/pendientes", "x"));
        assertNull(autenticar("corta", "GET", "/api/v1/comandas/impresion/pendientes", "corta"));
        assertNull(autenticar(null, "GET", "/api/v1/comandas/impresion/pendientes", "x"));
    }

    @Test
    void noPisaUnaAutenticacionExistente() throws Exception {
        SecurityContextHolder.getContext().setAuthentication(
                new org.springframework.security.authentication.UsernamePasswordAuthenticationToken("ana", null, java.util.List.of()));
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/comandas/impresion/pendientes");
        request.addHeader(AgenteImpresionClaveFilter.ENCABEZADO, CLAVE);
        new AgenteImpresionClaveFilter(CLAVE).doFilter(request, new MockHttpServletResponse(), new MockFilterChain());
        assertEquals("ana", SecurityContextHolder.getContext().getAuthentication().getName());
    }
}

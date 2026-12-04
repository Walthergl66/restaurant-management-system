package com.restaurante.comandas;

import com.restaurante.AbstractIntegracionApi;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** El agente de impresión se conecta con una clave propia (X-Agente-Clave), sin usuario ni sesión. */
@TestPropertySource(properties = "app.impresion.agente-clave=" + AgenteImpresionClaveIntegrationTest.CLAVE)
class AgenteImpresionClaveIntegrationTest extends AbstractIntegracionApi {

    static final String CLAVE = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    private static final String ENCABEZADO = "X-Agente-Clave";

    @Test
    void conLaClaveElAgenteListaLasOrdenesPendientes() throws Exception {
        mockMvc.perform(get("/api/v1/comandas/impresion/pendientes").header(ENCABEZADO, CLAVE))
                .andExpect(status().isOk());
    }

    @Test
    void conLaClaveElAgenteConfirmaYReportaErrorSinSerRechazado() throws Exception {
        for (String accion : new String[] {"enviado", "error"}) {
            mockMvc.perform(post("/api/v1/comandas/impresion/999999/" + accion)
                            .header(ENCABEZADO, CLAVE)
                            .contentType("application/json")
                            .content("{\"motivo\":\"prueba\"}"))
                    .andExpect(result -> {
                        int estado = result.getResponse().getStatus();
                        if (estado == 401 || estado == 403) {
                            throw new AssertionError("La clave del agente fue rechazada en /" + accion + ": " + estado);
                        }
                    });
        }
    }

    @Test
    void laClaveNoDaAccesoANingunOtroEndpoint() throws Exception {
        mockMvc.perform(get("/api/v1/comandas").header(ENCABEZADO, CLAVE)).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/usuarios").header(ENCABEZADO, CLAVE)).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/comandas/1/reimprimir").header(ENCABEZADO, CLAVE))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void unaClaveIncorrectaOSinClaveEsRechazada() throws Exception {
        mockMvc.perform(get("/api/v1/comandas/impresion/pendientes").header(ENCABEZADO, "x".repeat(64)))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/comandas/impresion/pendientes")).andExpect(status().isUnauthorized());
    }

    @Test
    void elUsuarioConPermisoSigueEntrandoConSuToken() throws Exception {
        mockMvc.perform(get("/api/v1/comandas/impresion/pendientes")
                        .header("Authorization", "Bearer " + tokenAdmin()))
                .andExpect(status().isOk());
    }
}

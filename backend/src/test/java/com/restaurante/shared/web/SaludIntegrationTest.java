package com.restaurante.shared.web;

import com.restaurante.AbstractIntegracionApi;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.hamcrest.Matchers.matchesPattern;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@DisplayName("Sondas /api/health y /api/ready")
class SaludIntegrationTest extends AbstractIntegracionApi {

    @Test
    @DisplayName("health responde 200 sin autenticación e identifica la instancia")
    void healthRespondeSinToken() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.instance_id").isNotEmpty());
    }

    @Test
    @DisplayName("ready responde 200 cuando PostgreSQL contesta")
    void readyConBaseDisponible() throws Exception {
        mockMvc.perform(get("/api/ready"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("READY"))
                .andExpect(jsonPath("$.checks.database").value("UP"));
    }

    @Test
    @DisplayName("reutiliza un X-Correlation-ID válido y reemplaza uno inválido")
    void correlacion() throws Exception {
        mockMvc.perform(get("/api/health").header("X-Correlation-ID", "prueba-correlacion-001"))
                .andExpect(header().string("X-Correlation-ID", "prueba-correlacion-001"));
        mockMvc.perform(get("/api/health").header("X-Correlation-ID", "malo\nINYECTADO"))
                .andExpect(header().string("X-Correlation-ID", not(matchesPattern(".*INYECTADO.*"))))
                .andExpect(header().string("X-Correlation-ID", matchesPattern("[0-9a-f-]{36}")));
    }
}

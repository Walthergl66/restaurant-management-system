package com.restaurante.usuarios;

import com.restaurante.AbstractIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Cualquier cuenta puede cambiar su propia contraseña con la actual; la
 * operación revoca todas sus sesiones.
 */
@AutoConfigureMockMvc
class CambiarPasswordPropiaIntegrationTest extends AbstractIntegrationTest {

    private static final String NUEVA = "Nueva#2468";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void cambiaLaPasswordYRevocaLasSesiones() throws Exception {
        String username = "pwd_propia_" + System.nanoTime();
        crearUsuario(username, "MESERO");
        String[] tokens = login(username, "clave123");

        cambiar(tokens[0], "clave123", NUEVA).andExpect(status().isNoContent());

        mockMvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + tokens[0]))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/auth/refresh").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"%s\"}".formatted(tokens[1])))
                .andExpect(status().isUnauthorized());
        // La anterior ya no entra y la nueva sí.
        mockMvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"%s\",\"password\":\"clave123\"}".formatted(username)))
                .andExpect(status().isUnauthorized());
        login(username, NUEVA);
    }

    @Test
    void rechazaPasswordActualIncorrectaSinRevocarLaSesion() throws Exception {
        String username = "pwd_propia_mal_" + System.nanoTime();
        crearUsuario(username, "CAJERO");
        String[] tokens = login(username, "clave123");

        cambiar(tokens[0], "otra-clave", NUEVA).andExpect(status().isUnprocessableContent());

        mockMvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + tokens[0]))
                .andExpect(status().isOk());
    }

    @Test
    void rechazaNuevaDebilOIgualAlaActual() throws Exception {
        String username = "pwd_propia_val_" + System.nanoTime();
        crearUsuario(username, "MESERO");
        String token = login(username, "clave123")[0];

        cambiar(token, "clave123", "debil").andExpect(status().isBadRequest());
        cambiar(token, "clave123", "clave123").andExpect(status().isBadRequest());
    }

    @Test
    void exigeAutenticacion() throws Exception {
        mockMvc.perform(patch("/api/v1/usuarios/me/password").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"passwordActual\":\"x\",\"nuevaPassword\":\"" + NUEVA + "\"}"))
                .andExpect(status().isUnauthorized());
    }

    private org.springframework.test.web.servlet.ResultActions cambiar(String token, String actual, String nueva)
            throws Exception {
        return mockMvc.perform(patch("/api/v1/usuarios/me/password")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"passwordActual\":\"%s\",\"nuevaPassword\":\"%s\"}".formatted(actual, nueva)));
    }

    private void crearUsuario(String username, String rolCodigo) throws Exception {
        mockMvc.perform(post("/api/v1/usuarios")
                        .header("Authorization", "Bearer " + login("admin", "admin123")[0])
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"%s","nombre":"Usuario Prueba","password":"clave123","rolCodigo":"%s"}
                                """.formatted(username, rolCodigo)))
                .andExpect(status().isCreated());
    }

    private String[] login(String username, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"%s\",\"password\":\"%s\"}".formatted(username, password)))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
        return new String[]{body.path("accessToken").asText(), body.path("refreshToken").asText()};
    }
}

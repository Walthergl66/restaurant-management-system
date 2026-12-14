package com.restaurante.usuarios;

import com.restaurante.AbstractIntegracionApi;
import com.restaurante.SoporteRegistro;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Duration;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * El administrador crea las cuentas de repartidor (no hay auto-registro): nacen habilitadas, con celular
 * obligatorio; el repartidor puede recuperar su contraseña por correo.
 */
class AdminCreaRepartidorIntegrationTest extends AbstractIntegracionApi {

    @MockitoBean
    private EmisorCorreo emisorCorreo;

    private String cuerpo(String correo, String celular) {
        String celularJson = celular == null ? "" : ",\"celular\":\"" + celular + "\"";
        return """
                {"username":"%s","nombre":"Repartidor Panel","password":"clave123","rolCodigo":"DELIVERY"%s}
                """.formatted(correo, celularJson);
    }

    @Test
    void elAdminCreaUnRepartidorHabilitadoQuePuedeIniciarSesion() throws Exception {
        long semilla = System.nanoTime();
        String correo = "rep_panel_" + Math.abs(semilla) + "@test.com";
        String celular = SoporteRegistro.celular(semilla);
        String admin = tokenAdmin();

        MvcResult creado = mockMvc.perform(post("/api/v1/usuarios")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(cuerpo(correo, celular)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.rol").value("DELIVERY"))
                .andExpect(jsonPath("$.celular").value(celular))
                .andReturn();
        long usuarioId = objectMapper.readTree(creado.getResponse().getContentAsString()).path("id").asLong();

        // Aparece en el listado de repartidores ya HABILITADO, con su nombre y celular.
        MvcResult lista = mockMvc.perform(get("/api/v1/delivery/repartidores")
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andReturn();
        boolean encontrado = false;
        for (var n : objectMapper.readTree(lista.getResponse().getContentAsString())) {
            if (n.path("usuarioId").asLong() == usuarioId) {
                encontrado = true;
                org.assertj.core.api.Assertions.assertThat(n.path("estado").asText()).isEqualTo("HABILITADO");
                org.assertj.core.api.Assertions.assertThat(n.path("nombre").asText()).isEqualTo("Repartidor Panel");
                org.assertj.core.api.Assertions.assertThat(n.path("celular").asText()).isEqualTo(celular);
            }
        }
        org.assertj.core.api.Assertions.assertThat(encontrado).isTrue();

        // Inicia sesión sin verificar correo: el administrador le entrega la cuenta lista.
        loginToken(correo, "clave123");
    }

    @Test
    void elCelularEsObligatorioParaUnRepartidor() throws Exception {
        mockMvc.perform(post("/api/v1/usuarios")
                        .header("Authorization", "Bearer " + tokenAdmin())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(cuerpo("rep_sin_celular_" + System.nanoTime() + "@test.com", null)))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void elRepartidorRecuperaSuContrasenaPorCorreoYElAdminPuedeCambiarla() throws Exception {
        long semilla = System.nanoTime();
        String correo = "rep_pass_" + Math.abs(semilla) + "@test.com";
        String admin = tokenAdmin();
        MvcResult creado = mockMvc.perform(post("/api/v1/usuarios")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(cuerpo(correo, SoporteRegistro.celular(semilla))))
                .andExpect(status().isCreated())
                .andReturn();
        long usuarioId = objectMapper.readTree(creado.getResponse().getContentAsString()).path("id").asLong();

        // El repartidor recibe un código y puede cambiar su contraseña.
        mockMvc.perform(post("/api/v1/auth/solicitar-recuperacion")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + correo + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.usuarioEncontrado").value(true));
        ArgumentCaptor<String> codigo = ArgumentCaptor.forClass(String.class);
        verify(emisorCorreo).enviarRecuperacionPassword(eq(correo), codigo.capture(), eq(Duration.ofMinutes(30)));
        mockMvc.perform(post("/api/v1/auth/verificar-recuperacion")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"%s\",\"token\":\"%s\"}".formatted(correo, codigo.getValue())))
                .andExpect(status().isNoContent());
        mockMvc.perform(post("/api/v1/auth/restablecer-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"%s\",\"nuevaPassword\":\"Nueva#Clave1\"}".formatted(codigo.getValue())))
                .andExpect(status().isNoContent());
        loginToken(correo, "Nueva#Clave1");

        // El administrador sí cambia la contraseña y la nueva funciona.
        mockMvc.perform(patch("/api/v1/usuarios/{id}/password", usuarioId)
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nuevaPassword\":\"nueva456\"}"))
                .andExpect(status().is2xxSuccessful());
        loginToken(correo, "nueva456");
    }
}

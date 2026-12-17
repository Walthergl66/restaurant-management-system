package com.restaurante.usuarios;

import com.restaurante.AbstractIntegrationTest;
import com.restaurante.SoporteRegistro;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import java.time.Duration;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

@AutoConfigureMockMvc
class LimiteEnviosCodigoIntegrationTest extends AbstractIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @MockitoBean EmisorCorreo correo;

    @Test
    void controlaAmbosTiposYConservaCodigoCuandoRechazaEnvio() throws Exception {
        long semilla = System.nanoTime();
        String username = SoporteRegistro.correo(semilla);
        mvc.perform(post("/api/v1/auth/registro").contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"username":"%s","nombre":"Cliente","cedula":"%s","celular":"%s","password":"Clave#123"}
                    """.formatted(username, SoporteRegistro.cedula(semilla), SoporteRegistro.celular(semilla))))
                .andExpect(status().isCreated());
        solicitar("reenviar-verificacion", username);
        verify(correo, times(1)).enviarCodigoVerificacion(eq(username), anyString());
        esperarMinuto(username, "verificacion");
        solicitar("reenviar-verificacion", username);
        esperarMinuto(username, "verificacion");
        solicitar("reenviar-verificacion", username);
        esperarMinuto(username, "verificacion");
        solicitar("reenviar-verificacion", username);
        ArgumentCaptor<String> verificacion = ArgumentCaptor.forClass(String.class);
        verify(correo, times(3)).enviarCodigoVerificacion(eq(username), verificacion.capture());
        mvc.perform(post("/api/v1/auth/verificar-email").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"%s\",\"codigo\":\"%s\"}".formatted(username, verificacion.getValue())))
                .andExpect(status().isOk());

        solicitar("solicitar-recuperacion", username);
        solicitar("solicitar-recuperacion", username);
        verify(correo, times(1)).enviarRecuperacionPassword(eq(username), anyString(), eq(Duration.ofMinutes(30)));
        esperarMinuto(username, "recuperacion");
        solicitar("solicitar-recuperacion", username);
        esperarMinuto(username, "recuperacion");
        solicitar("solicitar-recuperacion", username);
        esperarMinuto(username, "recuperacion");
        solicitar("solicitar-recuperacion", username);
        ArgumentCaptor<String> token = ArgumentCaptor.forClass(String.class);
        verify(correo, times(3)).enviarRecuperacionPassword(eq(username), token.capture(), eq(Duration.ofMinutes(30)));
        mvc.perform(post("/api/v1/auth/verificar-recuperacion").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"%s\",\"token\":\"%s\"}".formatted(username, token.getValue())))
                .andExpect(status().isNoContent());
        jdbc.update("update seguridad.usuarios set recuperacion_bloqueado_hasta = now() - interval '1 second' where username = ?", username);
        solicitar("solicitar-recuperacion", username);
        verify(correo, times(4)).enviarRecuperacionPassword(eq(username), anyString(), eq(Duration.ofMinutes(30)));
    }

    private void solicitar(String ruta, String username) throws Exception {
        String campo = "solicitar-recuperacion".equals(ruta) ? "email" : "username";
        var solicitud = mvc.perform(post("/api/v1/auth/" + ruta).contentType(MediaType.APPLICATION_JSON)
                .content("{\"%s\":\"%s\"}".formatted(campo, username)));
        solicitud
                .andExpect("solicitar-recuperacion".equals(ruta)
                        ? status().isOk()
                        : status().isNoContent());
        if ("solicitar-recuperacion".equals(ruta)) {
            solicitud.andExpect(jsonPath("$.usuarioEncontrado").value(true));
        }
    }

    private void esperarMinuto(String username, String tipo) {
        jdbc.update("update seguridad.usuarios set " + tipo + "_ultimo_envio = now() - interval '61 seconds' where username = ?", username);
    }
}

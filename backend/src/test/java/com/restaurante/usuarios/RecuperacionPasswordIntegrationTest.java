package com.restaurante.usuarios;

import com.restaurante.AbstractIntegrationTest;
import com.restaurante.SoporteRegistro;
import com.restaurante.usuarios.domain.RecuperacionPassword;
import com.restaurante.usuarios.domain.Usuario;
import com.restaurante.usuarios.infrastructure.RecuperacionPasswordRepository;
import com.restaurante.usuarios.infrastructure.UsuarioRepository;
import com.restaurante.usuarios.infrastructure.security.JwtProperties;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Duration;
import java.time.Instant;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

/**
 * RF-45: flujo de recuperación de contraseña con token de un solo uso.
 */
@AutoConfigureMockMvc
class RecuperacionPasswordIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private RecuperacionPasswordRepository recuperacionRepository;

    @Autowired
    private JwtProperties jwtProperties;

    @MockitoBean
    private EmisorCorreo emisorCorreo;

    @Test
    void solicitaIndicaSiLaCuentaExiste() throws Exception {
        // Usuario existente (registrado y verificado)
        String username = SoporteRegistro.correo(System.nanoTime());
        registrarYVerificar(username);

        mockMvc.perform(post("/api/v1/auth/solicitar-recuperacion")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s"}
                                """.formatted(username)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.usuarioEncontrado").value(true));

        // La app puede avisar si el correo no está registrado.
        mockMvc.perform(post("/api/v1/auth/solicitar-recuperacion")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"no_existe_%d@test.com"}
                                """.formatted(System.nanoTime())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.usuarioEncontrado").value(false));
    }

    @Test
    void otrosRolesNoRecibenCodigoYNoPuedenUsarCodigosAnteriores() throws Exception {
        Usuario admin = usuarioRepository.findByUsername("admin").orElseThrow();
        mockMvc.perform(post("/api/v1/auth/solicitar-recuperacion")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"admin\"}"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(emisorCorreo);

        String token = "440011";
        recuperacionRepository.save(new RecuperacionPassword(admin.getId(),
                RecuperacionPassword.hash(token, jwtProperties.getSecret()),
                Instant.now().plus(Duration.ofMinutes(30))));
        verificar("admin", token, 422);
        mockMvc.perform(post("/api/v1/auth/restablecer-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"440011\",\"nuevaPassword\":\"Nueva#Clave1\"}"))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void restableceConTokenValidoYCambiaElLogin() throws Exception {
        String username = SoporteRegistro.correo(System.nanoTime());
        registrarYVerificar(username);

        Usuario usuario = usuarioRepository.findByUsername(username).orElseThrow();
        String token = "123456";
        recuperacionRepository.save(new RecuperacionPassword(
                usuario.getId(), RecuperacionPassword.hash(token, jwtProperties.getSecret()),
                Instant.now().plus(Duration.ofMinutes(30))));

        // La verificación no consume el código y lo vincula al usuario solicitado.
        verificar(username, token, 204);
        verificar("otro@example.com", token, 422);
        verificar(username, "000000", 422);

        mockMvc.perform(post("/api/v1/auth/restablecer-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"token":"%s","nuevaPassword":"Nueva#Clave1"}
                                """.formatted(token)))
                .andExpect(status().isNoContent());

        // La contraseña anterior ya no sirve
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"%s","password":"Clave#123"}
                                """.formatted(username)))
                .andExpect(status().isUnauthorized());

        // La nueva contraseña sí
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"%s","password":"Nueva#Clave1"}
                                """.formatted(username)))
                .andExpect(status().isOk());

        // El token es de un solo uso
        verificar(username, token, 422);
        mockMvc.perform(post("/api/v1/auth/restablecer-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"token":"%s","nuevaPassword":"Otra#Clave1"}
                                """.formatted(token)))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void verificarRechazaCodigoVencidoYFormatoInvalido() throws Exception {
        String username = SoporteRegistro.correo(System.nanoTime());
        registrarYVerificar(username);
        Usuario usuario = usuarioRepository.findByUsername(username).orElseThrow();
        String token = "876543";
        recuperacionRepository.save(new RecuperacionPassword(usuario.getId(),
                RecuperacionPassword.hash(token, jwtProperties.getSecret()), Instant.now().minusSeconds(1)));
        verificar(username, token, 422);
        verificar(username, "123", 400);
    }

    private void verificar(String username, String token, int expectedStatus) throws Exception {
        mockMvc.perform(post("/api/v1/auth/verificar-recuperacion")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"%s","token":"%s"}
                                """.formatted(username, token)))
                .andExpect(status().is(expectedStatus));
    }

    @Test
    void rechazaTokenInvalido() throws Exception {
        mockMvc.perform(post("/api/v1/auth/restablecer-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"token":"000000","nuevaPassword":"Nueva#Clave1"}
                                """))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void rechazaPasswordDebilEnRestablecimiento() throws Exception {
        mockMvc.perform(post("/api/v1/auth/restablecer-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"token":"cualquiera","nuevaPassword":"nuevaClave1"}
                                """))
                .andExpect(status().isBadRequest());
    }

    private void registrarYVerificar(String username) throws Exception {
        long semilla = System.nanoTime();
        mockMvc.perform(post("/api/v1/auth/registro")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"%s","nombre":"Cliente Reset","cedula":"%s","celular":"%s","password":"Clave#123"}
                                """.formatted(username, SoporteRegistro.cedula(semilla),
                                SoporteRegistro.celular(semilla))))
                .andExpect(status().isCreated());

        ArgumentCaptor<String> codigo = ArgumentCaptor.forClass(String.class);
        verify(emisorCorreo).enviarCodigoVerificacion(eq(username), codigo.capture());
        mockMvc.perform(post("/api/v1/auth/verificar-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"%s","codigo":"%s"}
                                """.formatted(username, codigo.getValue())))
                .andExpect(status().isOk());
    }
}

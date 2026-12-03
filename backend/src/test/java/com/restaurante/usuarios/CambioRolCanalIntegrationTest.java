package com.restaurante.usuarios;

import com.restaurante.AbstractIntegrationTest;
import com.restaurante.SoporteRegistro;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Regresión: una cuenta registrada desde móvil (CLIENTE) debe poder acceder al canal
 * web después de que un administrador le asigne un rol web autorizado, usando las mismas
 * credenciales. El acceso se determina por el rol vigente y permisos efectivos, no por el
 * canal de registro.
 */
@AutoConfigureMockMvc
class CambioRolCanalIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private EmisorCorreo emisorCorreo;

    @Test
    void clienteRegistradoEnMovilPuedeAccederAWebTrasCambioACocina() throws Exception {
        long semilla = System.nanoTime();
        String correo = SoporteRegistro.correo(semilla);
        String cedula = SoporteRegistro.cedula(semilla);
        String celular = SoporteRegistro.celular(semilla);
        String password = "Clave#123";

        // 1) Registro público móvil -> CLIENTE pendiente verificación
        mockMvc.perform(post("/api/v1/auth/registro")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"%s","nombre":"Cliente Movil","password":"%s","cedula":"%s","celular":"%s"}
                                """.formatted(correo, password, cedula, celular)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.emailVerificado").value(false));

        ArgumentCaptor<String> codigo = ArgumentCaptor.forClass(String.class);
        verify(emisorCorreo).enviarCodigoVerificacion(eq(correo), codigo.capture());

        mockMvc.perform(post("/api/v1/auth/verificar-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"%s","codigo":"%s"}
                                """.formatted(correo, codigo.getValue())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.usuario.rol").value("CLIENTE"));

        // 2) Admin cambia rol a COCINA
        Long usuarioId = buscarUsuarioIdPorUsername(correo);
        String adminToken = loginToken("admin", "admin123");
        mockMvc.perform(put("/api/v1/usuarios/{id}", usuarioId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nombre":"Cliente Movil","rolCodigo":"COCINA","activo":true}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rol").value("COCINA"));

        // 3) Mismas credenciales -> login web debe funcionar con rol vigente
        MvcResult login = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"%s","password":"%s"}
                                """.formatted(correo, password)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.usuario.rol").value("COCINA"))
                .andExpect(jsonPath("$.usuario.username").value(correo))
                .andReturn();

        String accessToken = objectMapper.readTree(login.getResponse().getContentAsString()).path("accessToken").asText();

        // 4) /me refleja rol y permisos vigentes
        mockMvc.perform(get("/api/v1/auth/me")
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rol").value("COCINA"))
                .andExpect(jsonPath("$.permisos").isArray());
    }

    @Test
    void cambioDeRolInvalidaSesionesAnteriores() throws Exception {
        String username = "cocina_sesion_" + System.nanoTime() % 1_000_000_000L;
        Long id = crearUsuario(username, "COCINA", "clave123");
        String tokenViejo = loginToken(username, "clave123");

        mockMvc.perform(get("/api/v1/auth/me")
                        .header("Authorization", "Bearer " + tokenViejo))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rol").value("COCINA"));

        String adminToken = loginToken("admin", "admin123");
        mockMvc.perform(put("/api/v1/usuarios/{id}", id)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nombre":"Usuario Prueba","rolCodigo":"CAJERO","activo":true}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rol").value("CAJERO"));

        // Token anterior ya no debe autorizar.
        mockMvc.perform(get("/api/v1/auth/me")
                        .header("Authorization", "Bearer " + tokenViejo))
                .andExpect(status().isUnauthorized());

        // Nuevo login refleja rol vigente.
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"%s","password":"clave123"}
                                """.formatted(username)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.usuario.rol").value("CAJERO"));
    }

    private Long crearUsuario(String username, String rolCodigo, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/usuarios")
                        .header("Authorization", "Bearer " + loginToken("admin", "admin123"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"%s","nombre":"Usuario Prueba","password":"%s","rolCodigo":"%s"}
                                """.formatted(username, password, rolCodigo)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).path("id").asLong();
    }

    private Long buscarUsuarioIdPorUsername(String username) throws Exception {
        String adminToken = loginToken("admin", "admin123");
        MvcResult result = mockMvc.perform(get("/api/v1/usuarios")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("pagina", "0")
                        .param("tamanio", "200"))
                .andExpect(status().isOk())
                .andReturn();
        var root = objectMapper.readTree(result.getResponse().getContentAsString());
        for (var item : root.path("content")) {
            if (username.equalsIgnoreCase(item.path("username").asText())) {
                return item.path("id").asLong();
            }
        }
        throw new AssertionError("Usuario no encontrado: " + username);
    }

    private String loginToken(String username, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"%s","password":"%s"}
                                """.formatted(username, password)))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).path("accessToken").asText();
    }
}

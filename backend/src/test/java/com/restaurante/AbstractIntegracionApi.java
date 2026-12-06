package com.restaurante;

import com.restaurante.delivery.application.ConfigRestauranteService;
import com.restaurante.delivery.domain.TipoCobertura;
import com.restaurante.usuarios.domain.Rol;
import com.restaurante.usuarios.domain.RolCodigo;
import com.restaurante.usuarios.domain.Usuario;
import com.restaurante.usuarios.infrastructure.RolRepository;
import com.restaurante.usuarios.infrastructure.UsuarioRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.List;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Base de las pruebas de integración sobre la API: MockMvc, Jackson 3 y
 * utilidades de autenticación para los tests.
 */
@AutoConfigureMockMvc
public abstract class AbstractIntegracionApi extends AbstractIntegrationTest {

    @Autowired
    protected MockMvc mockMvc;

    @Autowired
    protected ObjectMapper objectMapper;

    @Autowired
    protected UsuarioRepository usuarioRepository;

    @Autowired
    protected RolRepository rolRepository;

    @Autowired
    protected PasswordEncoder passwordEncoder;

    @Autowired(required = false)
    protected ConfigRestauranteService configRestauranteService;

    /** La base compartida debe iniciar cada prueba con cobertura utilizable. */
    @BeforeEach
    protected void prepararEstadoGlobalCompartido() {
        habilitarCoberturaDomicilioParaPruebas();
    }

    /** La caja es única para todo el restaurante; no debe quedar abierta para otra prueba. */
    @AfterEach
    protected void cerrarCajaAbiertaAlFinalizarPrueba() {
        try {
            MvcResult abierta = mockMvc.perform(get("/api/v1/cajas/abierta")
                            .header("Authorization", "Bearer " + tokenAdmin()))
                    .andReturn();
            if (abierta.getResponse().getStatus() != 200) return;

            long cajaId = objectMapper.readTree(abierta.getResponse().getContentAsString())
                    .path("id").asLong();
            mockMvc.perform(post("/api/v1/cajas/" + cajaId + "/cierre")
                            .header("Authorization", "Bearer " + tokenAdmin())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"montoReal\":0}"));
        } catch (Exception ignorada) {
            // No enmascarar el resultado de la prueba por una limpieza secundaria.
        }
    }

    /**
     * Crea un cliente como fixture de la prueba y devuelve su token.
     *
     * <p>El panel no puede crear usuarios CLIENTE: nacen por auto-registro en
     * la app móvil. El test los crea directo contra el repositorio porque lo
     * que se prueba aquí es el flujo del cliente, no el alta desde el panel.
     */
    protected String tokenCliente(String username, String password) {
        if (!usuarioRepository.existsByUsername(username)) {
            Rol rol = rolRepository.findByCodigo(RolCodigo.CLIENTE)
                    .orElseThrow(() -> new IllegalStateException("No existe el rol CLIENTE"));
            usuarioRepository.save(new Usuario(
                    username, passwordEncoder.encode(password), username, rol));
        }
        return loginToken(username, password);
    }

    protected String tokenAdmin() {
        return loginToken("admin", "admin123");
    }

    protected String loginToken(String username, String password) {
        MvcResult result = null;
        try {
            result = mockMvc.perform(post("/api/v1/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"username":"%s","password":"%s"}
                                    """.formatted(username, password)))
                    .andExpect(status().isOk())
                    .andReturn();
            return objectMapper.readTree(result.getResponse().getContentAsString())
                    .path("accessToken").asText();
        } catch (Exception e) {
            throw new IllegalStateException("No se pudo autenticar " + username, e);
        }
    }

    /**
     * Crea (si no existe) un usuario MESERO vía API y devuelve su token.
     * Idempotente: el contenedor compartido persiste entre clases de test.
     */
    protected String tokenMesero() {
        try {
            mockMvc.perform(post("/api/v1/usuarios")
                            .header("Authorization", "Bearer " + tokenAdmin())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"username":"mesero_test","nombre":"Mesero Test","password":"clave123","rolCodigo":"MESERO"}
                                    """))
                    .andExpect(result -> {
                        int status = result.getResponse().getStatus();
                        if (status != 201 && status != 409) {
                            throw new AssertionError("Esperaba 201 o 409 al crear el mesero, fue " + status);
                        }
                    });
        } catch (Exception e) {
            throw new IllegalStateException("No se pudo asegurar el usuario mesero", e);
        }
        return loginToken("mesero_test", "clave123");
    }

    /**
     * Permisos del empleado de cocina: los que el administrador le habilita
     * como funcionalidades puntuales. Es el mismo set que deja la migración
     * V17 a los cocineros existentes (los defaults de MESERO más los dos de
     * cocina que MESERO no trae).
     */
    private static final List<String> PERMISOS_COCINA = List.of(
            "anulaciones:solicitar",
            "catalogo:ver",
            "clientes:gestionar",
            "comandas:reenviar",
            "comandas:ver",
            "cuentas:gestionar",
            "cuentas:ver",
            "mesas:ver",
            "pedidos:confirmar",
            "pedidos:crear",
            "pedidos:editar",
            "pedidos:estado-listo",
            "pedidos:estado-preparacion",
            "pedidos:ver");

    /**
     * Crea (si no existe) un empleado de cocina y devuelve su token.
     *
     * La cocina ya no es un rol: es un MESERO al que el administrador le
     * habilita las funcionalidades de cocina (abrir comandas, marcar la
     * preparación y reimprimir). Idempotente: el contenedor compartido
     * persiste entre clases de test.
     */
    protected String tokenEmpleadoCocina(String username) {
        String jsonPermisos = PERMISOS_COCINA.stream()
                .map(p -> "\"" + p + "\"")
                .collect(java.util.stream.Collectors.joining(","));
        try {
            mockMvc.perform(post("/api/v1/usuarios")
                            .header("Authorization", "Bearer " + tokenAdmin())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"username":"%s","nombre":"Empleado de cocina","password":"clave456","rolCodigo":"MESERO","permisos":[%s]}
                                    """.formatted(username, jsonPermisos)))
                    .andExpect(result -> {
                        int status = result.getResponse().getStatus();
                        if (status != 201 && status != 409) {
                            throw new AssertionError("Esperaba 201 o 409 al crear el empleado de cocina, fue " + status);
                        }
                    });
        } catch (Exception e) {
            throw new IllegalStateException("No se pudo asegurar el empleado de cocina " + username, e);
        }
        return loginToken(username, "clave456");
    }

    /**
     * Crea un usuario MESERO con permisos explícitos acotados (sin los
     * defaults del rol) y devuelve su token. Sirve para probar el 403 de un
     * empleado al que el administrador no le habilitó esa funcionalidad.
     * El username debe ser único por test: no es idempotente.
     */
    protected String tokenMeseroConPermisos(String username, String... permisos) {
        String jsonPermisos = java.util.Arrays.stream(permisos)
                .map(p -> "\"" + p + "\"")
                .collect(java.util.stream.Collectors.joining(","));
        try {
            mockMvc.perform(post("/api/v1/usuarios")
                            .header("Authorization", "Bearer " + tokenAdmin())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"username":"%s","nombre":"Empleado Acotado","password":"clave123","rolCodigo":"MESERO","permisos":[%s]}
                                    """.formatted(username, jsonPermisos)))
                    .andExpect(status().isCreated());
        } catch (Exception e) {
            throw new IllegalStateException("No se pudo crear el empleado acotado " + username, e);
        }
        return loginToken(username, "clave123");
    }

    /** Configura una cobertura amplia para pruebas que necesitan domicilios válidos. */
    protected void habilitarCoberturaDomicilioParaPruebas() {
        if (configRestauranteService == null) return;
        var config = configRestauranteService.obtenerConfig();
        if (config.lat() == null || config.lng() == null) {
            configRestauranteService.fijarCoordenadasManual(new java.math.BigDecimal("-0.180653"), new java.math.BigDecimal("-78.467834"), "test");
        }
        configRestauranteService.configurarCobertura(TipoCobertura.RADIO, new java.math.BigDecimal("500"), null, "test");
    }

    /**
     * Crea una cuenta DELIVERY con el correo ya verificado y SIN registro operativo (como las cuentas antiguas
     * auto-registradas): queda PENDIENTE hasta que el administrador la habilite. El auto-registro de repartidores
     * ya no existe; para el alta normal se usa POST /api/v1/usuarios con el rol DELIVERY.
     */
    protected Long crearRepartidorSinHabilitar(String correo, String nombre, String celular, String password) {
        Rol rol = rolRepository.findByCodigo(RolCodigo.DELIVERY).orElseThrow();
        Usuario usuario = new Usuario(correo, passwordEncoder.encode(password), nombre, rol);
        usuario.asignarCelular(celular);
        return usuarioRepository.save(usuario).getId();
    }
}

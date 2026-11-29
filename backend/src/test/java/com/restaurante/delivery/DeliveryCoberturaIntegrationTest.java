package com.restaurante.delivery;

import com.restaurante.AbstractIntegracionApi;
import com.restaurante.delivery.application.ConfigRestauranteService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Zona de entrega a domicilio: el administrador define el radio máximo (km, en línea recta desde el restaurante);
 * el backend lo aplica al crear y confirmar un domicilio y le dice a la app si un punto del mapa está dentro.
 */
class DeliveryCoberturaIntegrationTest extends AbstractIntegracionApi {

    /** Restaurante en el centro; el punto "cerca" está a ≈2,2 km y el "lejos" a ≈11 km al norte. */
    private static final BigDecimal LAT_LOCAL = new BigDecimal("-0.180653");
    private static final BigDecimal LNG_LOCAL = new BigDecimal("-78.467834");
    private static final String CERCA = "\"lat\":-0.160653,\"lng\":-78.467834";
    private static final String LEJOS = "\"lat\":-0.080653,\"lng\":-78.467834";

    @Autowired
    private ConfigRestauranteService configRestaurante;

    private String adminToken;
    private String clienteToken;

    @BeforeEach
    void preparar() {
        adminToken = tokenAdmin();
        clienteToken = tokenCliente("cliente_cobertura", "claveCob123");
        configRestaurante.fijarCoordenadasManual(LAT_LOCAL, LNG_LOCAL, "test");
        configRestaurante.fijarRadio(null, "test");
    }

    /** El contenedor de pruebas es compartido: la zona no debe quedar activa para otras clases. */
    @AfterEach
    void quitarLaZona() {
        configRestaurante.fijarRadio(null, "test");
    }

    // ---- configuración (administrador) ----

    @Test
    void elAdministradorFijaYQuitaElRadio() throws Exception {
        mockMvc.perform(put("/api/v1/delivery/config-restaurante/cobertura")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"radioKm\":5}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.radioMaxKm").value(5.0));

        mockMvc.perform(get("/api/v1/delivery/config-restaurante")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.radioMaxKm").value(5.0));

        mockMvc.perform(put("/api/v1/delivery/config-restaurante/cobertura")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"radioKm\":null}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.radioMaxKm").doesNotExist());
    }

    @Test
    void unRadioInvalidoOSinPermisoSeRechaza() throws Exception {
        for (String cuerpo : new String[] {"{\"radioKm\":0}", "{\"radioKm\":-2}", "{\"radioKm\":501}"}) {
            mockMvc.perform(put("/api/v1/delivery/config-restaurante/cobertura")
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(cuerpo))
                    .andExpect(status().is4xxClientError());
        }
        mockMvc.perform(put("/api/v1/delivery/config-restaurante/cobertura")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"radioKm\":5}"))
                .andExpect(status().isForbidden());
    }

    // ---- lo que ve la app del cliente ----

    @Test
    void lasCondicionesInformanElRecargoYSoloLaZonaSiEstaActiva() throws Exception {
        mockMvc.perform(get("/api/v1/clientes/entrega/condiciones")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recargoDomicilio").value(1.5))
                .andExpect(jsonPath("$.radioKm").doesNotExist())
                .andExpect(jsonPath("$.origenLat").doesNotExist());

        configRestaurante.fijarRadio(new BigDecimal("5"), "test");

        mockMvc.perform(get("/api/v1/clientes/entrega/condiciones")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.radioKm").value(5.0))
                .andExpect(jsonPath("$.origenLat").value(-0.180653))
                .andExpect(jsonPath("$.origenLng").value(-78.467834));
    }

    @Test
    void laAppPreguntaSiUnPuntoDelMapaEstaDentro() throws Exception {
        configRestaurante.fijarRadio(new BigDecimal("5"), "test");

        mockMvc.perform(get("/api/v1/clientes/entrega/cobertura?lat=-0.160653&lng=-78.467834")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dentro").value(true))
                .andExpect(jsonPath("$.distanciaKm").value(org.hamcrest.Matchers.closeTo(2.22, 0.1)))
                .andExpect(jsonPath("$.radioKm").value(5.0));

        mockMvc.perform(get("/api/v1/clientes/entrega/cobertura?lat=-0.080653&lng=-78.467834")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dentro").value(false));
    }

    @Test
    void sinZonaTodoPuntoEstaDentro() throws Exception {
        mockMvc.perform(get("/api/v1/clientes/entrega/cobertura?lat=10&lng=10")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dentro").value(true))
                .andExpect(jsonPath("$.radioKm").doesNotExist());
    }

    // ---- aplicación de la zona al pedir ----

    @Test
    void unDomicilioDentroDeLaZonaSeCreaYSeConfirma() throws Exception {
        configRestaurante.fijarRadio(new BigDecimal("5"), "test");
        long direccionId = crearDireccion(CERCA);

        crearPedidoDomicilio(direccionId).andExpect(status().isOk());

        confirmar(ultimoCodigo).andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("CONFIRMADO"));
    }

    @Test
    void unDomicilioFueraDeLaZonaSeRechaza() throws Exception {
        configRestaurante.fijarRadio(new BigDecimal("5"), "test");
        long direccionId = crearDireccion(LEJOS);

        crearPedidoDomicilio(direccionId)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(containsString("fuera de la zona de entrega (máximo 5 km)")));
    }

    @Test
    void conZonaActivaUnDomicilioSinUbicacionSeRechaza() throws Exception {
        configRestaurante.fijarRadio(new BigDecimal("5"), "test");
        long direccionId = crearDireccion(null);

        crearPedidoDomicilio(direccionId)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(containsString("Marca tu ubicación en el mapa")));
    }

    @Test
    void sinZonaUnDomicilioSinUbicacionSigueFuncionandoComoAntes() throws Exception {
        long direccionId = crearDireccion(null);

        crearPedidoDomicilio(direccionId).andExpect(status().isOk());
    }

    @Test
    void sePuedeReducirLaZonaEntreElBorradorYLaConfirmacion() throws Exception {
        configRestaurante.fijarRadio(new BigDecimal("5"), "test");
        long direccionId = crearDireccion(CERCA);
        crearPedidoDomicilio(direccionId).andExpect(status().isOk());

        // El administrador achica la zona a 1 km: el punto (≈2,2 km) queda fuera al confirmar.
        configRestaurante.fijarRadio(new BigDecimal("1"), "test");

        confirmar(ultimoCodigo)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(containsString("fuera de la zona de entrega (máximo 1 km)")));
    }

    @Test
    void elRetiroNoDependeDeLaZona() throws Exception {
        configRestaurante.fijarRadio(new BigDecimal("1"), "test");
        long productoId = crearProducto();
        String codigo = "COB-RET-" + System.nanoTime();
        String idem = "idem-" + codigo;

        mockMvc.perform(post("/api/v1/clientes/pedidos")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"codigo":"%s","metodoPago":"EFECTIVO","metodoEntrega":"RETIRAR","idempotencyKey":"%s",
                                 "items":[{"productoId":%d,"cantidad":1,"extraIds":[],"ingredientesRemovidos":[]}]}
                                """.formatted(codigo, idem, productoId)))
                .andExpect(status().isOk());
    }

    // ---- helpers ----

    private String ultimoCodigo;
    private String ultimaClave;

    private org.springframework.test.web.servlet.ResultActions crearPedidoDomicilio(long direccionId) throws Exception {
        long productoId = crearProducto();
        ultimoCodigo = "COB-" + System.nanoTime();
        ultimaClave = "idem-" + ultimoCodigo;
        return mockMvc.perform(post("/api/v1/clientes/pedidos")
                .header("Authorization", "Bearer " + clienteToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"codigo":"%s","metodoPago":"EFECTIVO","metodoEntrega":"DOMICILIO","direccionId":%d,
                         "idempotencyKey":"%s",
                         "items":[{"productoId":%d,"cantidad":1,"extraIds":[],"ingredientesRemovidos":[]}]}
                        """.formatted(ultimoCodigo, direccionId, ultimaClave, productoId)));
    }

    private org.springframework.test.web.servlet.ResultActions confirmar(String codigo) throws Exception {
        return mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/confirmar")
                .header("Authorization", "Bearer " + clienteToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"idempotencyKey\":\"" + ultimaClave + "\"}"));
    }

    /** Dirección del cliente; {@code punto} es un fragmento JSON con lat y lng, o null si no marcó ubicación. */
    private long crearDireccion(String punto) throws Exception {
        String coordenadas = punto != null ? "," + punto : "";
        MvcResult res = mockMvc.perform(post("/api/v1/clientes/direcciones")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"etiqueta":"Casa-%d","direccion":"Av. Siempre Viva 742","telefono":"0999999999"%s}
                                """.formatted(System.nanoTime(), coordenadas)))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).path("id").asLong();
    }

    private long crearProducto() throws Exception {
        String body = mockMvc.perform(post("/api/v1/productos")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nombre":"ProdCob-%d","precio":9.00,"extraIds":[],"ingredientes":["cebolla"]}
                                """.formatted(System.nanoTime())))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).path("id").asLong();
    }
}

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
import static org.hamcrest.Matchers.closeTo;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Cobertura de entrega a domicilio: modos desactivada/radio/polígono, validación centralizada y protección de pedidos.
 */
class DeliveryCoberturaIntegrationTest extends AbstractIntegracionApi {

    private static final BigDecimal LAT_LOCAL = new BigDecimal("-0.180653");
    private static final BigDecimal LNG_LOCAL = new BigDecimal("-78.467834");
    private static final String CERCA = "\"lat\":-0.160653,\"lng\":-78.467834"; // ~2.22 km
    private static final String LEJOS = "\"lat\":-0.080653,\"lng\":-78.467834"; // ~11.1 km

    @Autowired
    private ConfigRestauranteService configRestaurante;

    private String adminToken;
    private String clienteToken;

    @BeforeEach
    void preparar() {
        adminToken = tokenAdmin();
        clienteToken = tokenCliente("cliente_cobertura", "claveCob123");
        configRestaurante.fijarCoordenadasManual(LAT_LOCAL, LNG_LOCAL, "test");
        configRestaurante.configurarCobertura(com.restaurante.delivery.domain.TipoCobertura.NO_CONFIGURADA, null, null, "test");
    }

    @AfterEach
    void limpiar() {
        // Cada test de esta clase prepara su modalidad explícitamente. Deja una
        // cobertura amplia para que no contamine los flujos de domicilio de
        // otras clases que comparten la base de datos de Testcontainers.
        configRestaurante.configurarCobertura(com.restaurante.delivery.domain.TipoCobertura.RADIO,
                new BigDecimal("500"), null, "test");
    }

    @Test
    void elAdministradorConfiguraRadioYSePersiste() throws Exception {
        mockMvc.perform(put("/api/v1/delivery/config-restaurante/cobertura")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tipoCobertura\":\"RADIO\",\"radioKm\":5}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tipoCobertura").value("RADIO"))
                .andExpect(jsonPath("$.radioMaxKm").value(5.0))
                .andExpect(jsonPath("$.entregasHabilitadas").value(true));

        mockMvc.perform(get("/api/v1/delivery/config-restaurante")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tipoCobertura").value("RADIO"))
                .andExpect(jsonPath("$.radioMaxKm").value(5.0));
    }

    @Test
    void compatibilidadEndpointRadioAntiguo() throws Exception {
        mockMvc.perform(put("/api/v1/delivery/config-restaurante/cobertura")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"radioKm\":5}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tipoCobertura").value("RADIO"))
                .andExpect(jsonPath("$.radioMaxKm").value(5.0));
    }

    @Test
    void unRadioInvalidoOSinPermisoSeRechaza() throws Exception {
        for (String cuerpo : new String[] {"{\"tipoCobertura\":\"RADIO\",\"radioKm\":0}", "{\"tipoCobertura\":\"RADIO\",\"radioKm\":-2}", "{\"tipoCobertura\":\"RADIO\",\"radioKm\":501}"}) {
            mockMvc.perform(put("/api/v1/delivery/config-restaurante/cobertura")
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(cuerpo))
                    .andExpect(status().is4xxClientError());
        }
        mockMvc.perform(put("/api/v1/delivery/config-restaurante/cobertura")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tipoCobertura\":\"RADIO\",\"radioKm\":5}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void lasCondicionesInformanEstadoDeCobertura() throws Exception {
        mockMvc.perform(get("/api/v1/clientes/entrega/condiciones")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recargoDomicilio").value(1.5))
                .andExpect(jsonPath("$.entregasHabilitadas").value(false))
                .andExpect(jsonPath("$.tipoCobertura").value("NO_CONFIGURADA"));

        configurarRadio("5");
        mockMvc.perform(get("/api/v1/clientes/entrega/condiciones")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entregasHabilitadas").value(true))
                .andExpect(jsonPath("$.tipoCobertura").value("RADIO"))
                .andExpect(jsonPath("$.radioKm").value(5.0))
                .andExpect(jsonPath("$.origenLat").value(-0.180653));
    }

    @Test
    void coberturaRadioDentroFueraYLimite() throws Exception {
        configurarRadio("5");
        mockMvc.perform(get("/api/v1/clientes/entrega/cobertura?lat=-0.160653&lng=-78.467834")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(true))
                .andExpect(jsonPath("$.reason").value("WITHIN_COVERAGE"))
                .andExpect(jsonPath("$.dentro").value(true))
                .andExpect(jsonPath("$.distanciaKm").value(closeTo(2.22, 0.1)));

        mockMvc.perform(get("/api/v1/clientes/entrega/cobertura?lat=-0.080653&lng=-78.467834")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.reason").value("OUTSIDE_COVERAGE"));

        // Punto aproximadamente en el límite norte del radio de 5 km.
        mockMvc.perform(get("/api/v1/clientes/entrega/cobertura?lat=-0.135700&lng=-78.467834")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(true))
                .andExpect(jsonPath("$.reason").value("WITHIN_COVERAGE"));
    }

    @Test
    void coberturaDesactivadaYNoConfigurada() throws Exception {
        mockMvc.perform(post("/api/v1/clientes/entrega/cobertura")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"latitude\":-0.160653,\"longitude\":-78.467834}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.reason").value("COVERAGE_NOT_CONFIGURED"));

        configurarTipo("DESACTIVADA");
        mockMvc.perform(get("/api/v1/clientes/entrega/cobertura?lat=-0.160653&lng=-78.467834")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.reason").value("DELIVERY_DISABLED"));
    }

    @Test
    void coberturaInvalida() throws Exception {
        configurarRadio("5");
        mockMvc.perform(post("/api/v1/clientes/entrega/cobertura")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"latitude\":95,\"longitude\":-78.467834}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.reason").value("INVALID_LOCATION"));
    }

    @Test
    void poligonoDentroFueraYBorde() throws Exception {
        configurarPoligonoCuadrado();
        mockMvc.perform(get("/api/v1/clientes/entrega/cobertura?lat=-0.180653&lng=-78.467834")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(true))
                .andExpect(jsonPath("$.reason").value("WITHIN_COVERAGE"));

        mockMvc.perform(get("/api/v1/clientes/entrega/cobertura?lat=-0.300000&lng=-78.467834")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.reason").value("OUTSIDE_COVERAGE"));

        // Borde norte exacto del cuadrado.
        mockMvc.perform(get("/api/v1/clientes/entrega/cobertura?lat=-0.100000&lng=-78.467834")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(true));
    }

    @Test
    void poligonoConcavoYMultiplesZonas() throws Exception {
        String geojson = """
                {"tipoCobertura":"POLIGONO","zonasGeojson":{"type":"FeatureCollection","features":[
                  {"type":"Feature","properties":{},"geometry":{"type":"Polygon","coordinates":[[[-78.50,-0.20],[-78.40,-0.20],[-78.40,-0.10],[-78.45,-0.10],[-78.45,-0.15],[-78.50,-0.15],[-78.50,-0.20]]]}},
                  {"type":"Feature","properties":{},"geometry":{"type":"Polygon","coordinates":[[[-78.30,-0.20],[-78.20,-0.20],[-78.20,-0.10],[-78.30,-0.10],[-78.30,-0.20]]]}}
                ]}}""";
        mockMvc.perform(put("/api/v1/delivery/config-restaurante/cobertura")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(geojson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tipoCobertura").value("POLIGONO"));

        // Dentro del recorte cóncavo: debe quedar fuera.
        mockMvc.perform(get("/api/v1/clientes/entrega/cobertura?lat=-0.125&lng=-78.475")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(false));

        // En la segunda zona.
        mockMvc.perform(get("/api/v1/clientes/entrega/cobertura?lat=-0.15&lng=-78.25")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(true));
    }

    @Test
    void crearYConfirmarDomicilioFueraDeCoberturaSeRechaza() throws Exception {
        configurarRadio("5");
        long direccionFuera = crearDireccion(LEJOS);

        crearPedidoDomicilio(direccionFuera)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("OUTSIDE_COVERAGE"));

        long direccionDentro = crearDireccion(CERCA);
        crearPedidoDomicilio(direccionDentro).andExpect(status().isOk());
        configurarRadio("1");
        confirmar(ultimoCodigo)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("OUTSIDE_COVERAGE"));
    }

    @Test
    void domicilioSinUbicacionConCoberturaActivaSeRechaza() throws Exception {
        configurarRadio("5");
        long direccionId = crearDireccion(null);
        crearPedidoDomicilio(direccionId)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("INVALID_LOCATION"));
    }

    @Test
    void coberturaDesactivadaBloqueaDomicilioPeroNoRetiro() throws Exception {
        configurarTipo("DESACTIVADA");
        long direccionId = crearDireccion(CERCA);
        crearPedidoDomicilio(direccionId)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("DELIVERY_DISABLED"));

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

    @Test
    void sinCoberturaConfiguradaNoPermiteDomicilio() throws Exception {
        long direccionId = crearDireccion(CERCA);
        crearPedidoDomicilio(direccionId)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("COVERAGE_NOT_CONFIGURED"));
    }

    // ---- helpers ----

    private String ultimoCodigo;
    private String ultimaClave;

    private void configurarRadio(String km) throws Exception {
        mockMvc.perform(put("/api/v1/delivery/config-restaurante/cobertura")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tipoCobertura\":\"RADIO\",\"radioKm\":" + km + "}"))
                .andExpect(status().isOk());
    }

    private void configurarTipo(String tipo) throws Exception {
        mockMvc.perform(put("/api/v1/delivery/config-restaurante/cobertura")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tipoCobertura\":\"" + tipo + "\"}"))
                .andExpect(status().isOk());
    }

    private void configurarPoligonoCuadrado() throws Exception {
        String body = """
                {"tipoCobertura":"POLIGONO","zonasGeojson":{"type":"FeatureCollection","features":[
                  {"type":"Feature","properties":{},"geometry":{"type":"Polygon","coordinates":[[[-78.567834,-0.280653],[-78.367834,-0.280653],[-78.367834,-0.100000],[-78.567834,-0.100000],[-78.567834,-0.280653]]]}}
                ]}}""";
        mockMvc.perform(put("/api/v1/delivery/config-restaurante/cobertura")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk());
    }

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

package com.restaurante.cobros;

import com.restaurante.AbstractIntegracionApi;
import com.restaurante.SoporteRegistro;
import com.restaurante.caja.Cajas;
import com.restaurante.delivery.domain.Coordenada;
import com.restaurante.delivery.domain.ResultadoRuta;
import com.restaurante.delivery.infrastructure.OrsClient;
import com.restaurante.usuarios.EmisorCorreo;
import com.restaurante.usuarios.domain.Usuario;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Optional;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Un pedido de la app queda completado al estar entregado Y cobrado, lo que ocurra al final. El efectivo de un
 * domicilio se cobra al entregar el repartidor; la rendición posterior no mueve la venta. ORS está MOCKEADO.
 */
class PedidoAppCompletadoIntegrationTest extends AbstractIntegracionApi {

    @MockitoBean
    private EmisorCorreo emisorCorreo;

    @MockitoBean
    private OrsClient orsClient;

    @Autowired
    private com.restaurante.clientes.infrastructure.PedidoClienteRepository pedidoClienteRepository;

    @Autowired
    private com.restaurante.delivery.infrastructure.ParadaRepository paradaRepository;

    @Autowired
    private com.restaurante.delivery.application.ConfigRestauranteService configRestaurante;

    @Autowired
    private Cajas cajas;

    private String adminToken;
    private String meseroToken;
    private String clienteToken;

    @BeforeEach
    void preparar() {
        habilitarCoberturaDomicilioParaPruebas();
        adminToken = tokenAdmin();
        meseroToken = tokenMesero();
        clienteToken = tokenCliente("cliente_completado", "claveComp123");
        Mockito.reset(orsClient);
        Mockito.when(orsClient.geocodeDireccion(anyString())).thenReturn(Optional.of(Coordenada.of(-0.19, -78.48)));
        configRestaurante.fijarCoordenadasManual(new BigDecimal("-0.180653"), new BigDecimal("-78.467834"), "test");
        Mockito.when(orsClient.calcularRuta(any(), any())).thenReturn(new ResultadoRuta("geometria-fake", 1500, 600));
    }

    @AfterEach
    void cerrarCaja() {
        try {
            MvcResult abierta = mockMvc.perform(get("/api/v1/cajas/abierta").header("Authorization", "Bearer " + adminToken))
                    .andReturn();
            if (abierta.getResponse().getStatus() == 200) {
                long cajaId = objectMapper.readTree(abierta.getResponse().getContentAsString()).path("id").asLong();
                mockMvc.perform(post("/api/v1/cajas/" + cajaId + "/cierre").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"montoReal\":0}"));
            }
        } catch (Exception ignorada) {
            // no enmascarar el resultado de la prueba
        }
    }

    private static final String MONITOR = "/api/v1/clientes/operacion/monitor-pedidos/";

    private JsonNode monitor(String codigo) throws Exception {
        return objectMapper.readTree(mockMvc.perform(get(MONITOR + codigo).header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    /** completadoAt del monitor; vacío mientras no esté completado (el JSON omite los nulos). */
    private String completadoAt(String codigo) throws Exception {
        JsonNode n = monitor(codigo).path("completadoAt");
        return n.isMissingNode() || n.isNull() ? "" : n.asText();
    }

    @Test
    void retiroCobradoEnCajaYEntregadoQuedaCompletado() throws Exception {
        Pedido p = pedidoListoRetiro("EFECTIVO", "6.00");
        abrirCaja();

        mockMvc.perform(post("/api/v1/cobros/pedidos-app/" + p.codigo + "/cobrar")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"metodo\":\"EFECTIVO\"}"))
                .andExpect(status().isOk());
        Assertions.assertFalse(completadoAt(p.codigo).isEmpty(), "cobrado cuenta como venta aunque no esté entregado");
        String alCobrar = completadoAt(p.codigo);

        mockMvc.perform(post("/api/v1/clientes/pedidos/" + p.codigo + "/entregar").header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completadoAt").isNotEmpty());
        String completadoAt = completadoAt(p.codigo);
        Assertions.assertEquals(alCobrar, completadoAt, "entregar después no mueve la venta");

        // Repetir la entrega y el cobro no mueve el instante.
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + p.codigo + "/entregar").header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/cobros/pedidos-app/" + p.codigo + "/cobrar")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"metodo\":\"EFECTIVO\"}"))
                .andExpect(status().isOk());
        Assertions.assertEquals(completadoAt, completadoAt(p.codigo));
    }

    @Test
    void domicilioEfectivoSeCompletaAlEntregarElRepartidor() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido p = pedidoListoDomicilio("EFECTIVO", "12.50");
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + p.codigo + "/despachar")
                .header("Authorization", "Bearer " + meseroToken)).andExpect(status().isOk());
        long paradaId = paradaParaEntregar(r, p);
        Assertions.assertTrue(completadoAt(p.codigo).isEmpty());

        entregar(r.token, paradaId, pinDe(p.id)).andExpect(status().isOk());

        String completadoAt = completadoAt(p.codigo);
        Assertions.assertFalse(completadoAt(p.codigo).isEmpty(), "completado al entregar con cobro POR_RENDIR");

        abrirCaja();
        mockMvc.perform(post("/api/v1/cobros/rendiciones/" + cobroPorRendirDe(r.correo) + "/recibir")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
        Assertions.assertEquals(completadoAt, completadoAt(p.codigo), "la rendición no mueve la venta");
    }

    @Test
    void domicilioTransferenciaCobradaAntesSeCompletaAlEntregar() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido p = pedidoListoDomicilio("TRANSFERENCIA", "9.00");
        abrirCaja();
        mockMvc.perform(post("/api/v1/cobros/pedidos-app/" + p.codigo + "/cobrar")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"metodo\":\"TRANSFERENCIA\",\"referencia\":\"REF-1\"}"))
                .andExpect(status().isOk());
        Assertions.assertFalse(completadoAt(p.codigo).isEmpty(), "cobrado cuenta como venta aunque no esté entregado");
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + p.codigo + "/despachar")
                .header("Authorization", "Bearer " + meseroToken)).andExpect(status().isOk());

        entregar(r.token, paradaParaEntregar(r, p), pinDe(p.id)).andExpect(status().isOk());

        Assertions.assertFalse(completadoAt(p.codigo).isEmpty());
    }

    // ---- helpers ----

    private record Repartidor(long usuarioId, long id, String token, String correo) {
    }

    private record Pedido(long id, String codigo) {
    }

    private void abrirCaja() throws Exception {
        mockMvc.perform(post("/api/v1/cajas/apertura").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"montoInicial\":0,\"ajusteMotivo\":\"Fondo inicial de prueba\"}"))
                .andExpect(status().isCreated());
    }

    private String pinDe(long pedidoId) {
        return pedidoClienteRepository.findById(pedidoId).orElseThrow().getPinEntrega();
    }

    private ResultActions entregar(String token, long paradaId, String pin) throws Exception {
        return mockMvc.perform(post("/api/v1/delivery/paradas/{id}/entregada", paradaId)
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"pin\":\"" + pin + "\"}"));
    }

    /** El repartidor toma el pedido enviado, crea el recorrido individual y lo inicia; devuelve la parada. */
    private long paradaParaEntregar(Repartidor r, Pedido p) throws Exception {
        MvcResult toma = mockMvc.perform(post("/api/v1/delivery/pedidos/{id}/tomar", p.id)
                        .header("Authorization", "Bearer " + r.token))
                .andExpect(status().isOk()).andReturn();
        long asignacionId = objectMapper.readTree(toma.getResponse().getContentAsString()).path("asignacionId").asLong();
        MvcResult rec = mockMvc.perform(post("/api/v1/delivery/recorridos")
                        .header("Authorization", "Bearer " + r.token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tipo\":\"INDIVIDUAL\",\"asignacionIds\":[" + asignacionId + "]}"))
                .andExpect(status().isCreated()).andReturn();
        long recorridoId = objectMapper.readTree(rec.getResponse().getContentAsString()).path("recorridoId").asLong();
        mockMvc.perform(post("/api/v1/delivery/recorridos/{id}/iniciar", recorridoId)
                .header("Authorization", "Bearer " + r.token)).andExpect(status().isOk());
        return paradaRepository.findByRecorridoIdOrderByOrdenAsc(recorridoId).get(0).getId();
    }

    private long cobroPorRendirDe(String correo) throws Exception {
        String cuerpo = mockMvc.perform(get("/api/v1/cobros/rendiciones/pendientes")
                        .header("Authorization", "Bearer " + adminToken))
                .andReturn().getResponse().getContentAsString();
        for (JsonNode grupo : objectMapper.readTree(cuerpo)) {
            if (correo.equals(grupo.path("cobradoPor").asText())) {
                return grupo.path("cobros").get(0).path("cobroId").asLong();
            }
        }
        throw new IllegalStateException("No hay efectivo por rendir de " + correo);
    }

    private Repartidor repartidorConToken() throws Exception {
        long semilla = System.nanoTime();
        String correo = "repartidor_comp_" + Math.abs(semilla) + "@test.com";
        String password = "Clave#123";
        crearRepartidorSinHabilitar(correo, "Repartidor Rend", SoporteRegistro.celular(semilla), password);
        Usuario usuario = usuarioRepository.findByUsername(correo).orElseThrow();
        usuario.marcarEmailVerificado();
        usuarioRepository.save(usuario);
        long usuarioId = usuario.getId();
        mockMvc.perform(post("/api/v1/delivery/repartidores/{usuarioId}/habilitar", usuarioId)
                .header("Authorization", "Bearer " + adminToken)).andExpect(status().isOk());
        MvcResult res = mockMvc.perform(get("/api/v1/delivery/repartidores").header("Authorization", "Bearer " + adminToken))
                .andReturn();
        long repartidorId = -1;
        for (JsonNode n : objectMapper.readTree(res.getResponse().getContentAsString())) {
            if (n.path("usuarioId").asLong() == usuarioId) {
                repartidorId = n.path("id").asLong();
            }
        }
        return new Repartidor(usuarioId, repartidorId, loginToken(correo, password), correo);
    }

    private Pedido pedidoListoDomicilio(String metodoPago, String precio) throws Exception {
        long productoId = crearProducto(precio);
        String codigo = "COMP-" + System.nanoTime();
        MvcResult dir = mockMvc.perform(post("/api/v1/clientes/direcciones")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"etiqueta":"Casa-%d","direccion":"Av. Siempre Viva 742","telefono":"0999999999","lat":-0.160653,"lng":-78.467834}
                                """.formatted(System.nanoTime())))
                .andExpect(status().isOk()).andReturn();
        long direccionId = objectMapper.readTree(dir.getResponse().getContentAsString()).path("id").asLong();
        mockMvc.perform(post("/api/v1/clientes/pedidos")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"codigo":"%s","metodoPago":"%s","metodoEntrega":"DOMICILIO","direccionId":%d,
                                 "idempotencyKey":"idem-%s",
                                 "items":[{"productoId":%d,"cantidad":1,"extraIds":[],"ingredientesRemovidos":[]}]}
                                """.formatted(codigo, metodoPago, direccionId, codigo, productoId)))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/confirmar")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idempotencyKey\":\"idem-" + codigo + "\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/en-preparacion")
                .header("Authorization", "Bearer " + adminToken)).andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/listo")
                .header("Authorization", "Bearer " + adminToken)).andExpect(status().isOk());
        return new Pedido(pedidoClienteRepository.findByCodigo(codigo).orElseThrow().getId(), codigo);
    }

    private Pedido pedidoListoRetiro(String metodoPago, String precio) throws Exception {
        long productoId = crearProducto(precio);
        String codigo = "COMP-RET-" + System.nanoTime();
        mockMvc.perform(post("/api/v1/clientes/pedidos")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"codigo":"%s","metodoPago":"%s","metodoEntrega":"RETIRAR","idempotencyKey":"idem-%s",
                                 "items":[{"productoId":%d,"cantidad":1,"extraIds":[],"ingredientesRemovidos":[]}]}
                                """.formatted(codigo, metodoPago, codigo, productoId)))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/confirmar")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idempotencyKey\":\"idem-" + codigo + "\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/en-preparacion")
                .header("Authorization", "Bearer " + adminToken)).andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/listo")
                .header("Authorization", "Bearer " + adminToken)).andExpect(status().isOk());
        return new Pedido(pedidoClienteRepository.findByCodigo(codigo).orElseThrow().getId(), codigo);
    }

    private long crearProducto(String precio) throws Exception {
        String body = mockMvc.perform(post("/api/v1/productos")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nombre":"ProdComp-%d","precio":%s,"extraIds":[],"ingredientes":["cebolla"]}
                                """.formatted(System.nanoTime(), precio)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).path("id").asLong();
    }
}

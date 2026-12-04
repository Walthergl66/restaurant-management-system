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
 * Domicilio en efectivo: el repartidor cobra contra entrega, el efectivo queda POR_RENDIR a su nombre y el cajero
 * lo marca pagado solo cuando recibe el dinero. El repartidor y el mesero ven lo que se debe; una transferencia sin
 * verificar no se entrega. ORS está MOCKEADO.
 */
class RendicionEfectivoIntegrationTest extends AbstractIntegracionApi {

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
        clienteToken = tokenCliente("cliente_rendicion", "claveRen123");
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

    // ---- cobro contra entrega ----

    @Test
    void elRepartidorVeCuantoCobrarYLuegoCuantoDebeRendir() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido p = pedidoEnviado("EFECTIVO", "12.50");
        long paradaId = paradaParaEntregar(r, p);

        // Antes de entregar: la entrega le indica el efectivo a cobrar.
        mockMvc.perform(get("/api/v1/delivery/mis-entregas").header("Authorization", "Bearer " + r.token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.asignaciones[?(@.codigo == '" + p.codigo + "')].montoACobrar")
                        .value(org.hamcrest.Matchers.hasItem(14.0)));

        entregar(r.token, paradaId, pinDe(p.id)).andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/delivery/mi-efectivo").header("Authorization", "Bearer " + r.token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(14.0))
                .andExpect(jsonPath("$.cobros.length()").value(1))
                .andExpect(jsonPath("$.cobros[0].codigo").value(p.codigo))
                .andExpect(jsonPath("$.cobros[0].monto").value(14.0));
    }

    @Test
    void elCajeroYElMeseroVenLoQueDebeCadaRepartidorPeroElClienteNo() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido p = pedidoEnviado("EFECTIVO", "5.00");
        entregar(r.token, paradaParaEntregar(r, p), pinDe(p.id)).andExpect(status().isOk());

        String paraElCajero = mockMvc.perform(get("/api/v1/cobros/rendiciones/pendientes")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Assertions.assertTrue(paraElCajero.contains(p.codigo), "el cajero ve el efectivo por rendir");
        Assertions.assertTrue(paraElCajero.contains(r.correo), "agrupado por el repartidor que lo cobró");

        mockMvc.perform(get("/api/v1/cobros/rendiciones/pendientes").header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/cobros/rendiciones/pendientes").header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/cobros/rendiciones/pendientes").header("Authorization", "Bearer " + r.token))
                .andExpect(status().isForbidden());
    }

    @Test
    void elMeseroSoloLeeYNoPuedeRecibirElEfectivo() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido p = pedidoEnviado("EFECTIVO", "5.00");
        entregar(r.token, paradaParaEntregar(r, p), pinDe(p.id)).andExpect(status().isOk());
        long cobroId = cobroPorRendirDe(r.correo);

        mockMvc.perform(post("/api/v1/cobros/rendiciones/" + cobroId + "/recibir").header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/cobros/rendiciones/" + cobroId + "/recibir").header("Authorization", "Bearer " + r.token))
                .andExpect(status().isForbidden());
    }

    // ---- recibir el efectivo ----

    @Test
    void elCajeroRecibeElEfectivoQuedaPagadoYEntraALaCaja() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido p = pedidoEnviado("EFECTIVO", "8.88");
        entregar(r.token, paradaParaEntregar(r, p), pinDe(p.id)).andExpect(status().isOk());
        long cobroId = cobroPorRendirDe(r.correo);
        abrirCaja();
        Instant desde = Instant.now().minus(1, ChronoUnit.MINUTES);

        mockMvc.perform(post("/api/v1/cobros/rendiciones/" + cobroId + "/recibir").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("PAGADO"))
                .andExpect(jsonPath("$.monto").value(10.38));

        long ingresos = cajas.movimientosEnPeriodo(desde, Instant.now().plus(1, ChronoUnit.MINUTES)).stream()
                .filter(m -> "INGRESO".equals(m.tipo()) && "EFECTIVO".equals(m.metodo())
                        && new BigDecimal("10.38").compareTo(m.monto()) == 0)
                .count();
        Assertions.assertEquals(1, ingresos, "el efectivo entra a la caja al recibirlo");

        mockMvc.perform(get("/api/v1/delivery/mi-efectivo").header("Authorization", "Bearer " + r.token))
                .andExpect(jsonPath("$.cobros.length()").value(0));
        mockMvc.perform(post("/api/v1/cobros/rendiciones/" + cobroId + "/recibir").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void sinCajaAbiertaNoSeRecibeElEfectivo() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido p = pedidoEnviado("EFECTIVO", "6.00");
        entregar(r.token, paradaParaEntregar(r, p), pinDe(p.id)).andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/cobros/rendiciones/" + cobroPorRendirDe(r.correo) + "/recibir")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(containsString("caja abierta")));
    }

    @Test
    void siElMontoRecibidoDifiereHayQueDecirElMotivo() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido p = pedidoEnviado("EFECTIVO", "10.00");
        entregar(r.token, paradaParaEntregar(r, p), pinDe(p.id)).andExpect(status().isOk());
        long cobroId = cobroPorRendirDe(r.correo);
        abrirCaja();

        mockMvc.perform(post("/api/v1/cobros/rendiciones/" + cobroId + "/recibir")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"montoRecibido\":10.00}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(containsString("motivo")));

        mockMvc.perform(post("/api/v1/cobros/rendiciones/" + cobroId + "/recibir")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"montoRecibido\":10.00,\"motivo\":\"Faltó el vuelto de un billete\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("PAGADO"));
    }

    @Test
    void unEfectivoRecibidoEnCeroNoCuentaComoVentaEnLosReportes() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido p = pedidoEnviado("EFECTIVO", "5.00");
        entregar(r.token, paradaParaEntregar(r, p), pinDe(p.id)).andExpect(status().isOk());
        long cobroId = cobroPorRendirDe(r.correo);
        abrirCaja();
        String consulta = "?desde=" + Instant.now().minus(1, ChronoUnit.MINUTES) + "&hasta=" + Instant.now().plus(1, ChronoUnit.HOURS);
        int ventasAntes = objectMapper.readTree(mockMvc.perform(get("/api/v1/reportes/ventas" + consulta)
                .header("Authorization", "Bearer " + adminToken)).andReturn().getResponse().getContentAsString()).path("numeroVentas").asInt();

        mockMvc.perform(post("/api/v1/cobros/rendiciones/" + cobroId + "/recibir")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"montoRecibido\":0,\"motivo\":\"El repartidor perdió el dinero\"}"))
                .andExpect(status().isOk());

        int ventasDespues = objectMapper.readTree(mockMvc.perform(get("/api/v1/reportes/ventas" + consulta)
                .header("Authorization", "Bearer " + adminToken)).andReturn().getResponse().getContentAsString()).path("numeroVentas").asInt();
        Assertions.assertEquals(ventasAntes, ventasDespues, "sin dinero recibido no hay venta que contar");
    }

    @Test
    void elCajeroNoPuedeSaltarseLaRendicionCobrandoElPedidoEnCaja() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido p = pedidoEnviado("EFECTIVO", "7.00");
        entregar(r.token, paradaParaEntregar(r, p), pinDe(p.id)).andExpect(status().isOk());
        abrirCaja();

        mockMvc.perform(post("/api/v1/cobros/pedidos-app/" + p.codigo + "/cobrar")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"metodo\":\"EFECTIVO\"}"))
                .andExpect(status().isUnprocessableEntity());
    }

    // ---- transferencia: no se entrega sin verificar ----

    @Test
    void unaTransferenciaSinVerificarNoSeAsignaNiSeEntregaYLaEntregaNoGastaIntentos() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido p = pedidoListo("TRANSFERENCIA", "9.00");

        // El administrador no puede asignarlo mientras no se verifique.
        mockMvc.perform(post("/api/v1/delivery/asignaciones")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"pedidoClienteId\":" + p.id + ",\"repartidorId\":" + r.id + "}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(containsString("transferencia")));

        // El cajero la verifica y entonces sí se puede enviar, tomar y entregar sin cobrar nada en la puerta.
        abrirCaja();
        mockMvc.perform(post("/api/v1/cobros/pedidos-app/" + p.codigo + "/cobrar")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"metodo\":\"TRANSFERENCIA\",\"referencia\":\"REF-998877\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + p.codigo + "/despachar").header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isOk());

        long paradaId = paradaParaEntregar(r, p);
        mockMvc.perform(get("/api/v1/delivery/mis-entregas").header("Authorization", "Bearer " + r.token))
                .andExpect(jsonPath("$.asignaciones[?(@.codigo == '" + p.codigo + "')].montoACobrar").isEmpty());
        entregar(r.token, paradaId, pinDe(p.id)).andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/delivery/mi-efectivo").header("Authorization", "Bearer " + r.token))
                .andExpect(jsonPath("$.cobros.length()").value(0));
    }

    // ---- helpers ----

    private record Repartidor(long usuarioId, long id, String token, String correo) {
    }

    private record Pedido(long id, String codigo) {
    }

    private void abrirCaja() throws Exception {
        mockMvc.perform(post("/api/v1/cajas/apertura").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"montoInicial\":0}"))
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
        String correo = "repartidor_rend_" + Math.abs(semilla) + "@test.com";
        String password = "Clave#123";
        mockMvc.perform(post("/api/v1/auth/registro-repartidor")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"%s","nombre":"Repartidor Rend","celular":"%s","password":"%s"}
                                """.formatted(correo, SoporteRegistro.celular(semilla), password)))
                .andExpect(status().isCreated());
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

    private Pedido pedidoListo(String metodoPago, String precio) throws Exception {
        long productoId = crearProducto(precio);
        String codigo = "REN-" + System.nanoTime();
        MvcResult dir = mockMvc.perform(post("/api/v1/clientes/direcciones")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"etiqueta":"Casa-%d","direccion":"Av. Siempre Viva 742","telefono":"0999999999"}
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

    /** Domicilio listo y enviado para entrega (en efectivo se envía directo; la transferencia exige cobro previo). */
    private Pedido pedidoEnviado(String metodoPago, String precio) throws Exception {
        Pedido p = pedidoListo(metodoPago, precio);
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + p.codigo + "/despachar")
                .header("Authorization", "Bearer " + meseroToken)).andExpect(status().isOk());
        return p;
    }

    private long crearProducto(String precio) throws Exception {
        String body = mockMvc.perform(post("/api/v1/productos")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nombre":"ProdRend-%d","precio":%s,"extraIds":[],"ingredientes":["cebolla"]}
                                """.formatted(System.nanoTime(), precio)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).path("id").asLong();
    }
}

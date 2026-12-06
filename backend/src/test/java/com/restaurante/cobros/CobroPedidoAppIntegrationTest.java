package com.restaurante.cobros;

import com.restaurante.AbstractIntegracionApi;
import com.restaurante.caja.Cajas;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Cobro de los pedidos de la app en caja: el retiro se paga antes de entregarlo en el mostrador y la transferencia
 * de un domicilio se verifica antes de enviarlo. El efectivo de un domicilio no se cobra aquí (lo cobra el
 * repartidor contra entrega). El ingreso queda en la caja abierta.
 */
class CobroPedidoAppIntegrationTest extends AbstractIntegracionApi {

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
        clienteToken = tokenCliente("cliente_cobros", "claveCob123");
    }

    /** La caja es un recurso único y el contenedor se comparte entre tests: cada test deja su turno cerrado. */
    @AfterEach
    void cerrarCaja() {
        try {
            MvcResult abierta = mockMvc.perform(get("/api/v1/cajas/abierta").header("Authorization", "Bearer " + adminToken))
                    .andReturn();
            if (abierta.getResponse().getStatus() == 200) {
                long cajaId = objectMapper.readTree(abierta.getResponse().getContentAsString()).path("id").asLong();
                mockMvc.perform(post("/api/v1/cajas/" + cajaId + "/cierre")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"montoReal\":0}"));
            }
        } catch (Exception ignorada) {
            // no enmascarar el resultado de la prueba
        }
    }

    // ---- retiro: se paga en caja antes de entregarlo ----

    @Test
    void unRetiroNoSeEntregaEnElMostradorHastaCobrarloEnCaja() throws Exception {
        abrirCaja();
        String codigo = retiroListo("EFECTIVO", "6.00");

        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/entregar").header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(containsString("aún no está pagado")));

        cobrar(adminToken, codigo, "EFECTIVO", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("PAGADO"))
                .andExpect(jsonPath("$.monto").value(6.0));

        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/entregar").header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ENTREGADO"));
    }

    @Test
    void elCobroQuedaComoIngresoEnLaCajaAbiertaYCobrarDosVecesNoLoDuplica() throws Exception {
        abrirCaja();
        String codigo = retiroListo("EFECTIVO", "7.77");
        Instant desde = Instant.now().minus(1, ChronoUnit.MINUTES);

        long primero = objectMapper.readTree(cobrar(adminToken, codigo, "EFECTIVO", null)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("cobroId").asLong();
        long segundo = objectMapper.readTree(cobrar(adminToken, codigo, "EFECTIVO", null)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("cobroId").asLong();

        assertEquals(primero, segundo, "cobrar otra vez devuelve el mismo cobro");
        long ingresos = cajas.movimientosEnPeriodo(desde, Instant.now().plus(1, ChronoUnit.MINUTES)).stream()
                .filter(m -> "INGRESO".equals(m.tipo()) && "EFECTIVO".equals(m.metodo())
                        && new BigDecimal("7.77").compareTo(m.monto()) == 0)
                .count();
        assertEquals(1, ingresos, "un solo ingreso en la caja por este pedido");
    }

    @Test
    void sinCajaAbiertaNoSeCobra() throws Exception {
        String codigo = retiroListo("EFECTIVO", "5.00");

        cobrar(adminToken, codigo, "EFECTIVO", null)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(containsString("caja abierta")));
    }

    @Test
    void laTransferenciaExigeLaReferenciaYLaTarjetaSeRechaza() throws Exception {
        abrirCaja();
        String codigo = retiroListo("TRANSFERENCIA", "8.00");

        cobrar(adminToken, codigo, "TRANSFERENCIA", null)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(containsString("referencia")));
        cobrar(adminToken, codigo, "TARJETA", null)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(containsString("TARJETA aún no está disponible")));
        cobrar(adminToken, codigo, "TRANSFERENCIA", "REF-123456")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.metodo").value("TRANSFERENCIA"))
                .andExpect(jsonPath("$.referencia").value("REF-123456"));
    }

    @Test
    void unPedidoSinConfirmarNoSeCobra() throws Exception {
        abrirCaja();
        long productoId = crearProducto("4.00");
        String codigo = "COB-BOR-" + System.nanoTime();
        crearPedidoCliente(codigo, "RETIRAR", "EFECTIVO", null, productoId);

        cobrar(adminToken, codigo, "EFECTIVO", null).andExpect(status().isUnprocessableEntity());
    }

    // ---- domicilio ----

    @Test
    void unDomicilioPagadoPorTransferenciaNoSeEnviaHastaVerificarla() throws Exception {
        abrirCaja();
        String codigo = domicilioListo("TRANSFERENCIA", "9.00");

        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/despachar").header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(containsString("transferencia aún no está verificada")));

        cobrar(adminToken, codigo, "TRANSFERENCIA", "REF-DOM-1").andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/despachar").header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ENVIADO"));
    }

    @Test
    void elEfectivoDeUnDomicilioNoSeCobraEnCaja() throws Exception {
        abrirCaja();
        String codigo = domicilioListo("EFECTIVO", "9.00");

        cobrar(adminToken, codigo, "EFECTIVO", null)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(containsString("repartidor")));
    }

    @Test
    void unDomicilioEnEfectivoSeEnviaSinCobroPrevio() throws Exception {
        String codigo = domicilioListo("EFECTIVO", "9.00");

        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/despachar").header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ENVIADO"));
    }

    // ---- lista de pedidos por cobrar ----

    @Test
    void laListaPorCobrarTraeRetirosYTransferenciasPeroNoElEfectivoDeDomicilios() throws Exception {
        abrirCaja();
        String retiro = retiroListo("EFECTIVO", "3.10");
        String transferencia = domicilioListo("TRANSFERENCIA", "3.20");
        String efectivoDomicilio = domicilioListo("EFECTIVO", "3.30");

        String lista = mockMvc.perform(get("/api/v1/cobros/pedidos-app/por-cobrar").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertTrue(lista.contains(retiro), "el retiro está por cobrar");
        assertTrue(lista.contains(transferencia), "la transferencia de un domicilio está por verificar");
        assertFalse(lista.contains(efectivoDomicilio), "el efectivo de un domicilio no se cobra en caja");

        cobrar(adminToken, retiro, "EFECTIVO", null).andExpect(status().isOk());
        String despues = mockMvc.perform(get("/api/v1/cobros/pedidos-app/por-cobrar").header("Authorization", "Bearer " + adminToken))
                .andReturn().getResponse().getContentAsString();
        assertFalse(despues.contains(retiro), "ya cobrado deja de aparecer");
        JsonNode primero = objectMapper.readTree(lista).get(0);
        assertTrue(primero.has("total") && primero.has("metodoPago") && primero.has("clienteNombre"));
    }

    // ---- permisos ----

    @Test
    void soloQuienCobraEnCajaVeLaListaYCobra() throws Exception {
        mockMvc.perform(get("/api/v1/cobros/pedidos-app/por-cobrar").header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/cobros/pedidos-app/por-cobrar").header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isForbidden());
        cobrar(meseroToken, "CUALQUIERA", "EFECTIVO", null).andExpect(status().isForbidden());
        cobrar(clienteToken, "CUALQUIERA", "EFECTIVO", null).andExpect(status().isForbidden());
    }

    // ---- helpers ----

    // ---- reportes y finanzas incluyen lo cobrado de la app ----

    @Test
    void loCobradoDeLaAppSumaEnLosReportesDeVentasYEnLasFinanzas() throws Exception {
        abrirCaja();
        String desde = Instant.now().minus(1, ChronoUnit.MINUTES).toString();
        String hasta = Instant.now().plus(1, ChronoUnit.HOURS).toString();
        String url = "?desde=" + desde + "&hasta=" + hasta;
        double ventasAntes = totalVentas(url);
        double ingresosAntes = ingresosFinanzas(url);
        String codigo = retiroListo("TRANSFERENCIA", "8.50");

        cobrar(adminToken, codigo, "TRANSFERENCIA", "TRF-REP-1").andExpect(status().isOk());

        assertEquals(ventasAntes + 8.5, totalVentas(url), 0.001, "el reporte de ventas suma el cobro de la app");
        assertEquals(ingresosAntes + 8.5, ingresosFinanzas(url), 0.001, "las finanzas suman el cobro de la app");
        JsonNode reporte = objectMapper.readTree(mockMvc.perform(get("/api/v1/reportes/ventas" + url)
                .header("Authorization", "Bearer " + adminToken)).andReturn().getResponse().getContentAsString());
        boolean porTransferencia = false;
        for (JsonNode metodo : reporte.path("porMetodo")) {
            if ("TRANSFERENCIA".equals(metodo.path("metodo").asText()) && metodo.path("total").asDouble() >= 8.5) {
                porTransferencia = true;
            }
        }
        assertTrue(porTransferencia, "el desglose por método incluye la transferencia");
    }

    @Test
    void elEfectivoPorRendirDeUnRepartidorAunNoCuentaComoVenta() throws Exception {
        abrirCaja();
        String desde = Instant.now().minus(1, ChronoUnit.MINUTES).toString();
        String hasta = Instant.now().plus(1, ChronoUnit.HOURS).toString();
        String url = "?desde=" + desde + "&hasta=" + hasta;
        double antes = totalVentas(url);
        // Un retiro sin cobrar: no hay dinero recibido todavía.
        retiroListo("EFECTIVO", "9.10");

        assertEquals(antes, totalVentas(url), 0.001, "un pedido sin cobrar no es una venta");
    }

    private double totalVentas(String consulta) throws Exception {
        return objectMapper.readTree(mockMvc.perform(get("/api/v1/reportes/ventas" + consulta)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("total").asDouble();
    }

    private double ingresosFinanzas(String consulta) throws Exception {
        return objectMapper.readTree(mockMvc.perform(get("/api/v1/finanzas/resumen" + consulta)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("ingresos").asDouble();
    }

    private void abrirCaja() throws Exception {
        mockMvc.perform(post("/api/v1/cajas/apertura")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"montoInicial\":0,\"ajusteMotivo\":\"Fondo inicial de prueba\"}"))
                .andExpect(status().isCreated());
    }

    private ResultActions cobrar(String token, String codigo, String metodo, String referencia) throws Exception {
        String cuerpo = referencia == null
                ? "{\"metodo\":\"" + metodo + "\"}"
                : "{\"metodo\":\"" + metodo + "\",\"referencia\":\"" + referencia + "\"}";
        return mockMvc.perform(post("/api/v1/cobros/pedidos-app/" + codigo + "/cobrar")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(cuerpo));
    }

    private String retiroListo(String metodoPago, String precio) throws Exception {
        long productoId = crearProducto(precio);
        String codigo = "COB-RET-" + System.nanoTime();
        crearPedidoCliente(codigo, "RETIRAR", metodoPago, null, productoId);
        confirmar(codigo);
        prepararYDejarListo(codigo);
        return codigo;
    }

    private String domicilioListo(String metodoPago, String precio) throws Exception {
        long productoId = crearProducto(precio);
        String codigo = "COB-DOM-" + System.nanoTime();
        crearPedidoCliente(codigo, "DOMICILIO", metodoPago, crearDireccion(), productoId);
        confirmar(codigo);
        prepararYDejarListo(codigo);
        return codigo;
    }

    private void crearPedidoCliente(String codigo, String entrega, String metodoPago, Long direccionId, long productoId)
            throws Exception {
        String direccion = direccionId != null ? "\"direccionId\":" + direccionId + "," : "";
        mockMvc.perform(post("/api/v1/clientes/pedidos")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"codigo":"%s","metodoPago":"%s","metodoEntrega":"%s",%s"idempotencyKey":"idem-%s",
                                 "items":[{"productoId":%d,"cantidad":1,"extraIds":[],"ingredientesRemovidos":[]}]}
                                """.formatted(codigo, metodoPago, entrega, direccion, codigo, productoId)))
                .andExpect(status().isOk());
    }

    private void confirmar(String codigo) throws Exception {
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/confirmar")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idempotencyKey\":\"idem-" + codigo + "\"}"))
                .andExpect(status().isOk());
    }

    private void prepararYDejarListo(String codigo) throws Exception {
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/en-preparacion")
                .header("Authorization", "Bearer " + adminToken)).andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/listo")
                .header("Authorization", "Bearer " + adminToken)).andExpect(status().isOk());
    }

    private long crearDireccion() throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/clientes/direcciones")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"etiqueta":"Casa-%d","direccion":"Av. Siempre Viva 742","telefono":"0999999999","lat":-0.160653,"lng":-78.467834}
                                """.formatted(System.nanoTime())))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).path("id").asLong();
    }

    private long crearProducto(String precio) throws Exception {
        String body = mockMvc.perform(post("/api/v1/productos")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nombre":"ProdCobro-%d","precio":%s,"extraIds":[],"ingredientes":["cebolla"]}
                                """.formatted(System.nanoTime(), precio)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).path("id").asLong();
    }
}

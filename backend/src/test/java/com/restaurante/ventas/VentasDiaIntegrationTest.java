package com.restaurante.ventas;

import com.restaurante.AbstractIntegracionApi;
import com.restaurante.pedidos.PedidoCompletado;
import com.restaurante.shared.ZonaNegocio;
import com.restaurante.usuarios.EmisorCorreo;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Las ventas por día salen de los pedidos completados (entregados y cobrados), contadas una sola vez y en el día
 * local del negocio. Otras pruebas comparten el contenedor y también dejan ventas de hoy: se comparan diferencias.
 */
class VentasDiaIntegrationTest extends AbstractIntegracionApi {

    private static final AtomicInteger NUMERO_MESA = new AtomicInteger(36000);

    @MockitoBean
    private EmisorCorreo emisorCorreo;

    @Autowired
    private ApplicationEventPublisher publisher;

    @Autowired
    private TransactionTemplate transaccion;

    @Autowired
    private ZonaNegocio zonaNegocio;

    private String admin;
    private String mesero;

    @BeforeEach
    void preparar() {
        admin = tokenAdmin();
        mesero = tokenMesero();
    }

    @AfterEach
    void limpiarCaja() {
        // La caja es única y el contenedor se comparte: se deja cerrada para no afectar otras pruebas.
        try {
            MvcResult abierta = mockMvc.perform(get("/api/v1/cajas/abierta")
                    .header("Authorization", "Bearer " + admin)).andReturn();
            if (abierta.getResponse().getStatus() == 200) {
                long cajaId = objectMapper.readTree(abierta.getResponse().getContentAsString()).path("id").asLong();
                mockMvc.perform(post("/api/v1/cajas/" + cajaId + "/cierre")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"montoReal\":0}"));
            }
        } catch (Exception ignorada) {
            // no enmascarar el resultado de la prueba
        }
    }

    @Test
    void mesaYAppSeSumanEnElDia() throws Exception {
        LocalDate hoy = zonaNegocio.fecha(Instant.now());
        Dia antes = dia(hoy);
        abrirCaja();

        long mesaId = crearMesa();
        String mesa = pedidoMesa(mesaId, "12.50", 1);
        marcarComanda(mesa, "en-preparacion");
        marcarComanda(mesa, "listo");
        cobrarCuenta(cuentaAbiertaDe(mesaId), "12.50");

        String app = pedidoListoRetiro("8.00");
        mockMvc.perform(post("/api/v1/cobros/pedidos-app/" + app + "/cobrar")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"metodo\":\"EFECTIVO\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + app + "/entregar").header("Authorization", "Bearer " + mesero))
                .andExpect(status().isOk());

        Dia despues = dia(hoy);
        assertEquals(0, new BigDecimal("20.50").compareTo(despues.total.subtract(antes.total)));
        assertEquals(0, new BigDecimal("12.50").compareTo(despues.totalMesa.subtract(antes.totalMesa)));
        assertEquals(0, new BigDecimal("8.00").compareTo(despues.totalApp.subtract(antes.totalApp)));
        assertEquals(2, despues.numeroPedidos - antes.numeroPedidos);

        JsonNode detalle = json(get("/api/v1/ventas/dias/" + hoy), admin);
        assertEquals(0, new BigDecimal("12.50").compareTo(montoDe(detalle, mesa)));
        assertEquals(0, new BigDecimal("8.00").compareTo(montoDe(detalle, app)));
    }

    @Test
    void anulacionAprobadaAntesDelCobroSeDescuenta() throws Exception {
        abrirCaja();
        long mesaId = crearMesa();
        String codigo = pedidoMesa(mesaId, "10.00", 2);
        long lineaId = json(get("/api/v1/pedidos/" + codigo), admin).path("lineas").get(0).path("id").asLong();
        mockMvc.perform(post("/api/v1/pedidos/" + codigo + "/items/" + lineaId + "/anulaciones")
                        .header("Authorization", "Bearer " + mesero)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cantidad\":1,\"motivo\":\"se cayó el plato\"}"))
                .andExpect(status().isCreated());
        long anulacionId = 0;
        for (JsonNode a : json(get("/api/v1/anulaciones?pedidoCodigo=" + codigo), admin)) {
            anulacionId = a.path("id").asLong();
        }
        mockMvc.perform(patch("/api/v1/anulaciones/" + anulacionId + "/aprobar")
                .header("Authorization", "Bearer " + admin)).andExpect(status().isOk());
        marcarComanda(codigo, "en-preparacion");
        marcarComanda(codigo, "listo");
        cobrarCuenta(cuentaAbiertaDe(mesaId), "10.00");

        JsonNode detalle = json(get("/api/v1/ventas/dias/" + zonaNegocio.fecha(Instant.now())), admin);
        assertEquals(0, new BigDecimal("10.00").compareTo(montoDe(detalle, codigo)));
    }

    @Test
    void eventoRepetidoNoDuplica() throws Exception {
        LocalDate hoy = zonaNegocio.fecha(Instant.now());
        abrirCaja();
        long mesaId = crearMesa();
        String codigo = pedidoMesa(mesaId, "7.00", 1);
        cobrarCuenta(cuentaAbiertaDe(mesaId), "7.00");
        Dia antes = dia(hoy);

        // El cobro ya completó el pedido: reenviar el evento no vuelve a sumarlo.
        Instant ahora = Instant.now();
        for (int i = 0; i < 2; i++) {
            transaccion.executeWithoutResult(s -> publisher.publishEvent(new PedidoCompletado(codigo, ahora)));
        }

        Dia despues = dia(hoy);
        assertEquals(0, BigDecimal.ZERO.compareTo(despues.total.subtract(antes.total)));
        assertEquals(0, despues.numeroPedidos - antes.numeroPedidos);
    }

    @Test
    void ventaCercaDeMedianocheCaeEnDiaLocal() throws Exception {
        abrirCaja();
        long mesaId = crearMesa();
        String codigo = pedidoMesa(mesaId, "5.00", 1);

        // Se publica el evento a mano (sin cobrar) para fijar el instante exacto. 04:30 UTC del 8 es 23:30 del 7 en Guayaquil.
        Instant medianoche = Instant.parse("2026-12-08T04:30:00Z");
        transaccion.executeWithoutResult(s -> publisher.publishEvent(new PedidoCompletado(codigo, medianoche)));

        JsonNode detalle = json(get("/api/v1/ventas/dias/2026-12-07"), admin);
        assertEquals(0, new BigDecimal("5.00").compareTo(montoDe(detalle, codigo)));
        MvcResult r = mockMvc.perform(get("/api/v1/ventas/dias/2026-12-08").header("Authorization", "Bearer " + admin)).andReturn();
        if (r.getResponse().getStatus() == 200) {
            JsonNode siguiente = objectMapper.readTree(r.getResponse().getContentAsString());
            assertTrue(montoDe(siguiente, codigo).signum() == 0, "no debe aparecer en el día siguiente");
        }
    }

    @Test
    void cuentaConVariosPedidosListosCompletaYRegistraTodos() throws Exception {
        abrirCaja();
        long mesaId = crearMesa();
        String a = pedidoMesa(mesaId, "5.00", 1);
        String b = pedidoMesa(mesaId, "7.00", 1);
        for (String codigo : new String[]{a, b}) {
            marcarComanda(codigo, "en-preparacion");
            marcarComanda(codigo, "listo");
        }
        cobrarCuenta(cuentaAbiertaDe(mesaId), "12.00");

        for (String codigo : new String[]{a, b}) {
            JsonNode pedido = json(get("/api/v1/pedidos/" + codigo), admin);
            assertTrue(pedido.hasNonNull("completadoAt"), "pedido sin completar: " + codigo);
        }
        JsonNode detalle = json(get("/api/v1/ventas/dias/" + zonaNegocio.fecha(Instant.now())), admin);
        assertEquals(0, new BigDecimal("5.00").compareTo(montoDe(detalle, a)));
        assertEquals(0, new BigDecimal("7.00").compareTo(montoDe(detalle, b)));
    }

    @Test
    void diaSinVentasDevuelve404() throws Exception {
        mockMvc.perform(get("/api/v1/ventas/dias/2001-01-01").header("Authorization", "Bearer " + admin))
                .andExpect(status().isNotFound());
    }

    @Test
    void meseroSinPermisoRecibe403() throws Exception {
        mockMvc.perform(get("/api/v1/ventas/dias").param("desde", "2026-12-01").param("hasta", "2026-12-31")
                        .header("Authorization", "Bearer " + mesero))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/ventas/dias/2026-12-07").header("Authorization", "Bearer " + mesero))
                .andExpect(status().isForbidden());
    }

    // ---- helpers ----

    private record Dia(BigDecimal total, BigDecimal totalMesa, BigDecimal totalApp, int numeroPedidos) {
    }

    private Dia dia(LocalDate fecha) throws Exception {
        JsonNode lista = json(get("/api/v1/ventas/dias").param("desde", fecha.toString()).param("hasta", fecha.toString()), admin);
        for (JsonNode d : lista) {
            if (fecha.toString().equals(d.path("fecha").asText())) {
                return new Dia(d.path("total").decimalValue(), d.path("totalMesa").decimalValue(),
                        d.path("totalApp").decimalValue(), d.path("numeroPedidos").asInt());
            }
        }
        return new Dia(BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, 0);
    }

    /** Monto del pedido en el detalle del día; cero si no aparece. */
    private BigDecimal montoDe(JsonNode detalle, String codigo) {
        for (JsonNode p : detalle.path("pedidos")) {
            if (codigo.equals(p.path("codigo").asText())) {
                return p.path("monto").decimalValue();
            }
        }
        return BigDecimal.ZERO;
    }

    private JsonNode json(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder req, String token) throws Exception {
        return objectMapper.readTree(mockMvc.perform(req.header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    private void abrirCaja() throws Exception {
        mockMvc.perform(post("/api/v1/cajas/apertura")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"montoInicial\":10.00,\"ajusteMotivo\":\"Fondo inicial de prueba\"}"))
                .andExpect(status().isCreated());
    }

    private void cobrarCuenta(long cuentaId, String monto) throws Exception {
        mockMvc.perform(post("/api/v1/cuentas/" + cuentaId + "/cobros")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"pagos\":[{\"metodo\":\"EFECTIVO\",\"monto\":%s}]}".formatted(monto)))
                .andExpect(status().isCreated());
    }

    private long cuentaAbiertaDe(long mesaId) throws Exception {
        for (JsonNode cuenta : json(get("/api/v1/cuentas?mesaId=" + mesaId), admin)) {
            if ("ABIERTA".equals(cuenta.path("estado").asText())) {
                return cuenta.path("id").asLong();
            }
        }
        throw new AssertionError("No hay cuenta abierta para la mesa");
    }

    private String pedidoMesa(long mesaId, String precio, int cantidad) throws Exception {
        long area = id(mockMvc.perform(post("/api/v1/areas").header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nombre\":\"Vta-%d\",\"descripcion\":\"prueba\"}".formatted(System.nanoTime() % 1_000_000)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        long producto = id(mockMvc.perform(post("/api/v1/productos").header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nombre\":\"PlatoV-%d\",\"precio\":%s,\"areaId\":%d,\"extraIds\":[],\"ingredientes\":[]}"
                                .formatted(System.nanoTime() % 1_000_000, precio, area)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        String codigo = "VTA-" + System.nanoTime();
        mockMvc.perform(post("/api/v1/pedidos").header("Authorization", "Bearer " + mesero)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"codigo\":\"%s\",\"mesaId\":%d}".formatted(codigo, mesaId)))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/v1/pedidos/" + codigo + "/items").header("Authorization", "Bearer " + mesero)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"productoId\":%d,\"cantidad\":%d,\"extraIds\":[],\"ingredientesRemovidos\":[]}"
                                .formatted(producto, cantidad)))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/v1/pedidos/" + codigo + "/confirmar").header("Authorization", "Bearer " + mesero)
                        .header("Idempotency-Key", "key-" + codigo))
                .andExpect(status().isOk());
        return codigo;
    }

    private void marcarComanda(String pedidoCodigo, String transicion) throws Exception {
        long comandaId = -1;
        for (JsonNode c : json(get("/api/v1/comandas"), admin)) {
            if (pedidoCodigo.equals(c.path("pedidoCodigo").asText()) && "ORDEN".equals(c.path("tipo").asText())) {
                comandaId = c.path("id").asLong();
            }
        }
        assertTrue(comandaId > 0, "El pedido " + pedidoCodigo + " no tiene comanda");
        mockMvc.perform(post("/api/v1/comandas/" + comandaId + "/" + transicion).header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk());
    }

    private long crearMesa() throws Exception {
        return id(mockMvc.perform(post("/api/v1/mesas").header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"numero\":%d,\"capacidad\":4}".formatted(NUMERO_MESA.incrementAndGet())))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
    }

    /** Retiro de la app, confirmado y listo para cobrar y entregar. */
    private String pedidoListoRetiro(String precio) throws Exception {
        String clienteToken = tokenCliente("cliente_ventas", "claveVentas123");
        String producto = mockMvc.perform(post("/api/v1/productos")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nombre":"ProdVta-%d","precio":%s,"extraIds":[],"ingredientes":["cebolla"]}
                                """.formatted(System.nanoTime(), precio)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long productoId = objectMapper.readTree(producto).path("id").asLong();
        String codigo = "VTA-RET-" + System.nanoTime();
        mockMvc.perform(post("/api/v1/clientes/pedidos")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"codigo":"%s","metodoPago":"EFECTIVO","metodoEntrega":"RETIRAR","idempotencyKey":"idem-%s",
                                 "items":[{"productoId":%d,"cantidad":1,"extraIds":[],"ingredientesRemovidos":[]}]}
                                """.formatted(codigo, codigo, productoId)))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/confirmar")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idempotencyKey\":\"idem-" + codigo + "\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/en-preparacion")
                .header("Authorization", "Bearer " + admin)).andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/listo")
                .header("Authorization", "Bearer " + admin)).andExpect(status().isOk());
        return codigo;
    }

    private long id(String json) throws Exception {
        return objectMapper.readTree(json).path("id").asLong();
    }
}

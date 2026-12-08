package com.restaurante.ventas;

import com.restaurante.AbstractIntegracionApi;
import com.restaurante.ventas.application.NoCobradosService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;

import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Un pedido que pasa un día sin cobrarse queda NO COBRADO, su cuenta se cierra y la auditoría dice quién tenía la caja. */
class NoCobradosIntegrationTest extends AbstractIntegracionApi {

    private static final AtomicInteger NUMERO_MESA = new AtomicInteger(37000);

    @Autowired
    private NoCobradosService noCobrados;

    @Autowired
    private JdbcTemplate jdbc;

    private String admin;
    private String mesero;

    @BeforeEach
    void preparar() {
        admin = tokenAdmin();
        mesero = tokenMesero();
    }

    @AfterEach
    void limpiarCaja() {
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
    void pedidoSinCobrarDeAyerQuedaNoCobradoYNoSePuedeCobrar() throws Exception {
        abrirCaja();
        long mesaId = crearMesa();
        String codigo = pedidoConfirmado(mesaId);
        long cuentaId = cuentaAbiertaDe(mesaId);
        jdbc.update("UPDATE operaciones.pedidos SET created_at = now() - interval '2 days' WHERE codigo = ?", codigo);

        noCobrados.ejecutar();

        assertNotNull(jdbc.queryForObject("SELECT no_cobrado_at FROM operaciones.pedidos WHERE codigo = ?",
                java.sql.Timestamp.class, codigo));
        mockMvc.perform(get("/api/v1/pedidos/" + codigo).header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.noCobradoAt").isNotEmpty())
                .andExpect(jsonPath("$.completadoAt").doesNotExist());
        assertEquals("CERRADA", jdbc.queryForObject("SELECT estado FROM operaciones.cuentas WHERE id = ?", String.class, cuentaId));
        mockMvc.perform(post("/api/v1/cuentas/" + cuentaId + "/cobros")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"pagos\":[{\"metodo\":\"EFECTIVO\",\"monto\":6.00}]}"))
                .andExpect(status().is4xxClientError());

        String detalle = jdbc.queryForObject(
                "SELECT detalle FROM auditoria.auditoria_eventos WHERE tipo = 'VENTA_NO_COBRADA' AND entidad_id = ?",
                String.class, codigo);
        assertTrue(detalle.contains("\"monto\": \"6.00\""), detalle);
        assertTrue(detalle.contains("cajaDelDia"), detalle);
    }

    @Test
    void pedidoDeHoyNoSeMarca() throws Exception {
        abrirCaja();
        long mesaId = crearMesa();
        String codigo = pedidoConfirmado(mesaId);

        noCobrados.ejecutar();

        mockMvc.perform(get("/api/v1/pedidos/" + codigo).header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.noCobradoAt").doesNotExist());
    }

    @Test
    void pedidoCobradoNoSeMarcaAunqueSeaDeAyer() throws Exception {
        abrirCaja();
        long mesaId = crearMesa();
        String codigo = pedidoConfirmado(mesaId);
        mockMvc.perform(post("/api/v1/cuentas/" + cuentaAbiertaDe(mesaId) + "/cobros")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"pagos\":[{\"metodo\":\"EFECTIVO\",\"monto\":6.00}]}"))
                .andExpect(status().isCreated());
        jdbc.update("UPDATE operaciones.pedidos SET created_at = now() - interval '2 days' WHERE codigo = ?", codigo);

        noCobrados.ejecutar();

        mockMvc.perform(get("/api/v1/pedidos/" + codigo).header("Authorization", "Bearer " + admin))
                .andExpect(jsonPath("$.noCobradoAt").doesNotExist())
                .andExpect(jsonPath("$.completadoAt").isNotEmpty());
    }

    private void abrirCaja() throws Exception {
        mockMvc.perform(post("/api/v1/cajas/apertura")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"montoInicial\":10.00,\"ajusteMotivo\":\"Fondo inicial de prueba\"}"))
                .andExpect(status().isCreated());
    }

    @SuppressWarnings("unused")
    private void cobrar(long cuentaId) throws Exception {
        mockMvc.perform(post("/api/v1/cuentas/" + cuentaId + "/cobros")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"pagos\":[{\"metodo\":\"EFECTIVO\",\"monto\":6.00}]}"))
                .andExpect(status().isCreated());
    }

    private long cuentaAbiertaDe(long mesaId) throws Exception {
        String body = mockMvc.perform(get("/api/v1/cuentas?mesaId=" + mesaId)
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        for (JsonNode cuenta : objectMapper.readTree(body)) {
            if ("ABIERTA".equals(cuenta.path("estado").asText())) {
                return cuenta.path("id").asLong();
            }
        }
        throw new AssertionError("No hay cuenta abierta para la mesa");
    }

    private String pedidoConfirmado(long mesaId) throws Exception {
        long area = id(mockMvc.perform(post("/api/v1/areas").header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nombre\":\"Compl-%d\",\"descripcion\":\"prueba\"}".formatted(System.nanoTime() % 1_000_000)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        long producto = id(mockMvc.perform(post("/api/v1/productos").header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nombre\":\"PlatoC-%d\",\"precio\":6.00,\"areaId\":%d,\"extraIds\":[],\"ingredientes\":[]}"
                                .formatted(System.nanoTime() % 1_000_000, area)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        String codigo = "CMP-" + System.nanoTime();
        mockMvc.perform(post("/api/v1/pedidos").header("Authorization", "Bearer " + mesero)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"codigo\":\"%s\",\"mesaId\":%d}".formatted(codigo, mesaId)))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/v1/pedidos/" + codigo + "/items").header("Authorization", "Bearer " + mesero)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"productoId\":%d,\"cantidad\":1,\"extraIds\":[],\"ingredientesRemovidos\":[]}".formatted(producto)))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/v1/pedidos/" + codigo + "/confirmar").header("Authorization", "Bearer " + mesero)
                        .header("Idempotency-Key", "key-" + codigo))
                .andExpect(status().isOk());
        return codigo;
    }

    private void marcarComanda(String pedidoCodigo, String transicion) throws Exception {
        JsonNode todas = objectMapper.readTree(mockMvc.perform(get("/api/v1/comandas").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        long comandaId = -1;
        for (JsonNode c : todas) {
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

    private long id(String json) throws Exception {
        return objectMapper.readTree(json).path("id").asLong();
    }
}

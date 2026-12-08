package com.restaurante.pedidos;

import com.restaurante.AbstractIntegracionApi;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;

import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Un pedido de mesa se completa al estar entregado y cobrado, en el orden en que ocurra. */
class PedidoCompletadoIntegrationTest extends AbstractIntegracionApi {

    private static final AtomicInteger NUMERO_MESA = new AtomicInteger(34000);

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
    void cobrarCuentaConPedidoListoLoCompleta() throws Exception {
        abrirCaja();
        long mesaId = crearMesa();
        String codigo = pedidoConfirmado(mesaId);
        marcarComanda(codigo, "en-preparacion");
        marcarComanda(codigo, "listo");

        cobrar(cuentaAbiertaDe(mesaId));

        mockMvc.perform(get("/api/v1/pedidos/" + codigo).header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ENTREGADO"))
                .andExpect(jsonPath("$.completadoAt").isNotEmpty());
    }

    @Test
    void pedidoEnCocinaAlCobrarSeEntregaYSeCompleta() throws Exception {
        abrirCaja();
        long mesaId = crearMesa();
        String codigo = pedidoConfirmado(mesaId);
        marcarComanda(codigo, "en-preparacion");

        cobrar(cuentaAbiertaDe(mesaId));

        mockMvc.perform(get("/api/v1/pedidos/" + codigo).header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ENTREGADO"))
                .andExpect(jsonPath("$.completadoAt").isNotEmpty());
    }

    @Test
    void pedidoSoloConfirmadoAlCobrarSeEntregaYSeCompleta() throws Exception {
        abrirCaja();
        long mesaId = crearMesa();
        String codigo = pedidoConfirmado(mesaId);

        cobrar(cuentaAbiertaDe(mesaId));

        mockMvc.perform(get("/api/v1/pedidos/" + codigo).header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ENTREGADO"))
                .andExpect(jsonPath("$.completadoAt").isNotEmpty());
    }

    @Test
    void servidoYLuegoCobradoQuedaCompletado() throws Exception {
        abrirCaja();
        long mesaId = crearMesa();
        String codigo = pedidoConfirmado(mesaId);
        marcarComanda(codigo, "en-preparacion");
        marcarComanda(codigo, "listo");
        mockMvc.perform(post("/api/v1/pedidos/" + codigo + "/entregar").header("Authorization", "Bearer " + mesero))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ENTREGADO"))
                .andExpect(jsonPath("$.completadoAt").doesNotExist());

        cobrar(cuentaAbiertaDe(mesaId));

        mockMvc.perform(get("/api/v1/pedidos/" + codigo).header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ENTREGADO"))
                .andExpect(jsonPath("$.completadoAt").isNotEmpty());
    }

    private void abrirCaja() throws Exception {
        mockMvc.perform(post("/api/v1/cajas/apertura")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"montoInicial\":10.00,\"ajusteMotivo\":\"Fondo inicial de prueba\"}"))
                .andExpect(status().isCreated());
    }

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

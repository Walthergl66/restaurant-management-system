package com.restaurante.anulaciones;

import com.restaurante.AbstractIntegracionApi;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;

import java.util.concurrent.atomic.AtomicInteger;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Una vez cobrada la cuenta no se admiten anulaciones: el dinero cobrado se devuelve aparte. */
class AnulacionCuentaCobradaIntegrationTest extends AbstractIntegracionApi {

    private static final String DETALLE =
            "La cuenta de este pedido ya fue cobrada: registra una devolución en lugar de una anulación";
    private static final AtomicInteger NUMERO_MESA = new AtomicInteger(35000);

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
    void noSePuedeSolicitarAnulacionConCuentaCobrada() throws Exception {
        abrirCaja();
        long mesaId = crearMesa();
        String codigo = pedidoConfirmado(mesaId);
        long lineaId = lineaIdDe(codigo);
        cobrar(cuentaAbiertaDe(mesaId));

        mockMvc.perform(post("/api/v1/pedidos/" + codigo + "/items/" + lineaId + "/anulaciones")
                        .header("Authorization", "Bearer " + mesero)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cantidad\":1,\"motivo\":\"cliente se arrepintió\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(DETALLE));
    }

    @Test
    void noSePuedeAprobarSolicitudHechaAntesDelCobro() throws Exception {
        abrirCaja();
        long mesaId = crearMesa();
        String codigo = pedidoConfirmado(mesaId);
        long lineaId = lineaIdDe(codigo);
        mockMvc.perform(post("/api/v1/pedidos/" + codigo + "/items/" + lineaId + "/anulaciones")
                        .header("Authorization", "Bearer " + mesero)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cantidad\":1,\"motivo\":\"se cayó el plato\"}"))
                .andExpect(status().isCreated());
        long anulacionId = anulacionSolicitadaDe(codigo, lineaId);
        cobrar(cuentaAbiertaDe(mesaId));

        mockMvc.perform(patch("/api/v1/anulaciones/" + anulacionId + "/aprobar")
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(DETALLE));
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

    private long lineaIdDe(String codigo) throws Exception {
        String body = mockMvc.perform(get("/api/v1/pedidos/" + codigo)
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode lineas = objectMapper.readTree(body).path("lineas");
        if (lineas.isEmpty()) {
            throw new AssertionError("El pedido no tiene líneas: " + codigo);
        }
        return lineas.get(0).path("id").asLong();
    }

    private long anulacionSolicitadaDe(String codigo, long lineaId) throws Exception {
        String body = mockMvc.perform(get("/api/v1/anulaciones?pedidoCodigo=" + codigo)
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        for (JsonNode anulacion : objectMapper.readTree(body)) {
            if (anulacion.path("lineaId").asLong() == lineaId
                    && "SOLICITADA".equals(anulacion.path("estado").asText())) {
                return anulacion.path("id").asLong();
            }
        }
        throw new AssertionError("No hay anulación solicitada para la línea " + lineaId);
    }

    private String pedidoConfirmado(long mesaId) throws Exception {
        long area = id(mockMvc.perform(post("/api/v1/areas").header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nombre\":\"AnC-%d\",\"descripcion\":\"prueba\"}".formatted(System.nanoTime() % 1_000_000)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        long producto = id(mockMvc.perform(post("/api/v1/productos").header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nombre\":\"PlatoAnC-%d\",\"precio\":6.00,\"areaId\":%d,\"extraIds\":[],\"ingredientes\":[]}"
                                .formatted(System.nanoTime() % 1_000_000, area)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        String codigo = "ANC-" + System.nanoTime();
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

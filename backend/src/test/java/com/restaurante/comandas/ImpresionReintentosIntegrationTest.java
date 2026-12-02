package com.restaurante.comandas;

import com.restaurante.AbstractIntegracionApi;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Reintentos de impresión (PENDIENTE hasta agotar intentos) y estado de impresión de cada comanda. */
class ImpresionReintentosIntegrationTest extends AbstractIntegracionApi {

    @Test
    void unErrorDeImpresionDejaLaOrdenPendienteHastaAgotarLosReintentos() throws Exception {
        Comanda c = crearComanda();
        long orden = ordenPendiente(c.codigo()).path("id").asLong();

        reportarError(orden);
        assertEquals(1, ordenPendiente(c.codigo()).path("intentos").asInt());
        reportarError(orden);
        assertEquals(2, ordenPendiente(c.codigo()).path("intentos").asInt());
        reportarError(orden);
        assertNull(ordenPendiente(c.codigo()), "agotados los reintentos deja de estar pendiente");
    }

    @Test
    void lasOrdenesFallidasSeVenEnLaComanda() throws Exception {
        Comanda c = crearComanda();
        assertEquals("PENDIENTE", impresionDe(c.id()));

        long orden = ordenPendiente(c.codigo()).path("id").asLong();
        reportarError(orden);
        assertEquals("PENDIENTE", impresionDe(c.id()), "con reintentos por delante sigue pendiente");
        reportarError(orden);
        reportarError(orden);
        assertEquals("FALLIDO", impresionDe(c.id()));

        Comanda otra = crearComanda();
        long ordenOtra = ordenPendiente(otra.codigo()).path("id").asLong();
        mockMvc.perform(post("/api/v1/comandas/impresion/" + ordenOtra + "/enviado")
                        .header("Authorization", "Bearer " + tokenAdmin()))
                .andExpect(status().isOk());
        assertEquals("ENVIADO", impresionDe(otra.id()));
    }

    @Test
    void reimprimirUnaFallidaLaVuelveAImprimir() throws Exception {
        Comanda c = crearComanda();
        long orden = ordenPendiente(c.codigo()).path("id").asLong();
        reportarError(orden);
        reportarError(orden);
        reportarError(orden);
        assertEquals("FALLIDO", impresionDe(c.id()));

        mockMvc.perform(post("/api/v1/comandas/" + c.id() + "/reimprimir")
                        .header("Authorization", "Bearer " + tokenAdmin()))
                .andExpect(status().isOk());

        assertEquals("PENDIENTE", impresionDe(c.id()));
        JsonNode nueva = ordenPendiente(c.codigo());
        assertNotNull(nueva);
        assertEquals(true, nueva.path("reimpresion").asBoolean());
    }

    @Test
    void elListadoTraeElEstadoDeImpresionDeCadaComanda() throws Exception {
        Comanda a = crearComanda();
        Comanda b = crearComanda();
        long ordenB = ordenPendiente(b.codigo()).path("id").asLong();
        mockMvc.perform(post("/api/v1/comandas/impresion/" + ordenB + "/enviado")
                        .header("Authorization", "Bearer " + tokenAdmin()))
                .andExpect(status().isOk());

        JsonNode activas = objectMapper.readTree(mockMvc.perform(get("/api/v1/comandas?activas=true")
                        .header("Authorization", "Bearer " + tokenAdmin()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        String estadoA = null;
        String estadoB = null;
        for (JsonNode c : activas) {
            if (c.path("id").asLong() == a.id()) {
                estadoA = c.path("impresion").asText();
            }
            if (c.path("id").asLong() == b.id()) {
                estadoB = c.path("impresion").asText();
            }
        }
        assertEquals("PENDIENTE", estadoA);
        assertEquals("ENVIADO", estadoB);
    }

    private void reportarError(long orden) throws Exception {
        mockMvc.perform(post("/api/v1/comandas/impresion/" + orden + "/error")
                        .header("Authorization", "Bearer " + tokenAdmin())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"motivo\":\"impresora apagada\"}"))
                .andExpect(status().isOk());
    }

    /** La orden pendiente del pedido, o {@code null} si ya no hay. */
    private JsonNode ordenPendiente(String codigo) throws Exception {
        JsonNode todas = objectMapper.readTree(mockMvc.perform(get("/api/v1/comandas/impresion/pendientes")
                        .header("Authorization", "Bearer " + tokenAdmin()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        JsonNode ultima = null;
        for (JsonNode o : todas) {
            if (codigo.equals(o.path("pedidoCodigo").asText())) {
                ultima = o;
            }
        }
        return ultima;
    }

    private String impresionDe(long comandaId) throws Exception {
        JsonNode c = objectMapper.readTree(mockMvc.perform(get("/api/v1/comandas/" + comandaId)
                        .header("Authorization", "Bearer " + tokenAdmin()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        return c.path("impresion").isMissingNode() ? null : c.path("impresion").asText();
    }

    private record Comanda(long id, String codigo) {
    }

    /** Un pedido de salón confirmado con un producto con área; devuelve su comanda. */
    private Comanda crearComanda() throws Exception {
        String admin = tokenAdmin();
        String mesero = tokenMesero();
        long sufijo = System.nanoTime() % 100000;
        long area = crear(post("/api/v1/areas"), admin,
                "{\"nombre\":\"Reint-%d\",\"descripcion\":\"área de prueba\"}".formatted(sufijo));
        long producto = crear(post("/api/v1/productos"), admin,
                "{\"nombre\":\"Plato-reint-%d\",\"precio\":5.00,\"areaId\":%d,\"extraIds\":[],\"ingredientes\":[]}"
                        .formatted(sufijo, area));
        long mesa = crear(post("/api/v1/mesas"), admin,
                "{\"numero\":%d,\"capacidad\":4}".formatted(50000 + sufijo));
        String codigo = "REINT-" + System.nanoTime();
        mockMvc.perform(post("/api/v1/pedidos")
                        .header("Authorization", "Bearer " + mesero)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"codigo\":\"%s\",\"mesaId\":%d}".formatted(codigo, mesa)))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/v1/pedidos/" + codigo + "/items")
                        .header("Authorization", "Bearer " + mesero)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"productoId\":%d,\"cantidad\":1,\"extraIds\":[],\"ingredientesRemovidos\":[]}"
                                .formatted(producto)))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/v1/pedidos/" + codigo + "/confirmar")
                        .header("Authorization", "Bearer " + mesero)
                        .header("Idempotency-Key", "key-" + codigo))
                .andExpect(status().isOk());

        JsonNode comandas = objectMapper.readTree(mockMvc.perform(get("/api/v1/comandas")
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        for (JsonNode c : comandas) {
            if (codigo.equals(c.path("pedidoCodigo").asText())) {
                return new Comanda(c.path("id").asLong(), codigo);
            }
        }
        throw new AssertionError("No se generó la comanda del pedido " + codigo);
    }

    private long crear(MockHttpServletRequestBuilder req, String token, String json) throws Exception {
        String body = mockMvc.perform(req.header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content(json))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).path("id").asLong();
    }
}

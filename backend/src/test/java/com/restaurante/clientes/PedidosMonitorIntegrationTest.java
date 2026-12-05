package com.restaurante.clientes;

import com.restaurante.AbstractIntegracionApi;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class PedidosMonitorIntegrationTest extends AbstractIntegracionApi {

    private static final String MONITOR = "/api/v1/clientes/operacion/monitor-pedidos";

    @Test
    void muestraElPedidoDeLaAppAlAdminSoloTrasConfirmarlo() throws Exception {
        String cliente = "Bearer " + tokenCliente("cliente_monitor", "claveMonitor123");
        String admin = "Bearer " + tokenAdmin();
        String mesero = "Bearer " + tokenMesero();
        String codigo = "MONITOR-" + System.nanoTime();
        String idempotencyKey = "idem-" + codigo;
        String producto = mockMvc.perform(post("/api/v1/productos")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nombre":"Producto %s","precio":8.50,"extraIds":[],"ingredientes":[]}
                                """.formatted(codigo)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        long productoId = objectMapper.readTree(producto).path("id").asLong();

        mockMvc.perform(post("/api/v1/clientes/pedidos")
                        .header("Authorization", cliente)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"codigo":"%s","metodoPago":"EFECTIVO","metodoEntrega":"RETIRAR",
                                 "idempotencyKey":"%s","items":[{"productoId":%d,"cantidad":2,
                                    "extraIds":[],"ingredientesRemovidos":[]}]}
                                """.formatted(codigo, idempotencyKey, productoId)))
                .andExpect(status().isOk());

        mockMvc.perform(get(MONITOR).header("Authorization", admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].codigo", not(hasItem(codigo))));
        mockMvc.perform(get(MONITOR + "/{codigo}", codigo).header("Authorization", admin))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/api/v1/clientes/pedidos/{codigo}/confirmar", codigo)
                        .header("Authorization", cliente)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"idempotencyKey":"%s"}
                                """.formatted(idempotencyKey)))
                .andExpect(status().isOk());

        mockMvc.perform(get(MONITOR).header("Authorization", admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].codigo", hasItem(codigo)));
        mockMvc.perform(get(MONITOR + "/{codigo}", codigo).header("Authorization", admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("CONFIRMADO"))
                .andExpect(jsonPath("$.metodoEntrega").value("RETIRAR"))
                .andExpect(jsonPath("$.total").value(17.0))
                .andExpect(jsonPath("$.lineas[0].cantidad").value(2))
                .andExpect(jsonPath("$.clienteId").doesNotExist())
                .andExpect(jsonPath("$.pinEntrega").doesNotExist());

        mockMvc.perform(get(MONITOR).header("Authorization", cliente))
                .andExpect(status().isForbidden());
        mockMvc.perform(get(MONITOR + "/{codigo}", codigo).header("Authorization", mesero))
                .andExpect(status().isForbidden());
    }
}

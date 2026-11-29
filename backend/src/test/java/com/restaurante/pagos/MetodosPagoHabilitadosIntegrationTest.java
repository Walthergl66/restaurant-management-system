package com.restaurante.pagos;

import com.restaurante.AbstractIntegracionApi;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Hoy se cobra en efectivo o transferencia; la tarjeta queda para la pasarela (Datafast). */
class MetodosPagoHabilitadosIntegrationTest extends AbstractIntegracionApi {

    private String adminToken;
    private String clienteToken;

    @BeforeEach
    void preparar() {
        adminToken = tokenAdmin();
        clienteToken = tokenCliente("cliente_metodos", "claveMet123");
    }

    @Test
    void laCajaConsultaLosMetodosHabilitados() throws Exception {
        mockMvc.perform(get("/api/v1/pagos/metodos").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.habilitados[0]").value("EFECTIVO"))
                .andExpect(jsonPath("$.habilitados[1]").value("TRANSFERENCIA"))
                .andExpect(jsonPath("$.habilitados.length()").value(2));
    }

    @Test
    void sinPermisoDeCobrarNoSeConsultan() throws Exception {
        mockMvc.perform(get("/api/v1/pagos/metodos").header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void lasCondicionesDelClienteInformanLosMetodosHabilitados() throws Exception {
        mockMvc.perform(get("/api/v1/clientes/entrega/condiciones").header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.metodosPagoHabilitados[0]").value("EFECTIVO"))
                .andExpect(jsonPath("$.metodosPagoHabilitados[1]").value("TRANSFERENCIA"))
                .andExpect(jsonPath("$.metodosPagoHabilitados.length()").value(2));
    }

    @Test
    void unPedidoDeLaAppConTarjetaSeRechazaYConTransferenciaSeAcepta() throws Exception {
        long productoId = crearProducto();

        pedido("MET-T-" + System.nanoTime(), "TARJETA", productoId)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(containsString("TARJETA aún no está disponible")));

        pedido("MET-X-" + System.nanoTime(), "TRANSFERENCIA", productoId).andExpect(status().isOk());
        pedido("MET-E-" + System.nanoTime(), "EFECTIVO", productoId).andExpect(status().isOk());
    }

    @Test
    void elCobroEnCajaConTarjetaSeRechazaAntesDeTocarLaCuenta() throws Exception {
        // Falla por el método, no por la cuenta inexistente: la validación del método va primero.
        mockMvc.perform(post("/api/v1/cuentas/999999/cobros")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"pagos\":[{\"metodo\":\"TARJETA\",\"monto\":5.00}],\"documento\":null}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(containsString("TARJETA aún no está disponible")));
    }

    private org.springframework.test.web.servlet.ResultActions pedido(String codigo, String metodoPago, long productoId)
            throws Exception {
        return mockMvc.perform(post("/api/v1/clientes/pedidos")
                .header("Authorization", "Bearer " + clienteToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"codigo":"%s","metodoPago":"%s","metodoEntrega":"RETIRAR","idempotencyKey":"idem-%s",
                         "items":[{"productoId":%d,"cantidad":1,"extraIds":[],"ingredientesRemovidos":[]}]}
                        """.formatted(codigo, metodoPago, codigo, productoId)));
    }

    private long crearProducto() throws Exception {
        String body = mockMvc.perform(post("/api/v1/productos")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nombre":"ProdMet-%d","precio":6.00,"extraIds":[],"ingredientes":["cebolla"]}
                                """.formatted(System.nanoTime())))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).path("id").asLong();
    }
}

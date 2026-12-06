package com.restaurante.pagos;

import com.restaurante.AbstractIntegracionApi;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Con la tarjeta habilitada (cuando exista la pasarela), un domicilio sigue sin poder pagarse con tarjeta: el repartidor
 * solo cobra efectivo y la transferencia la verifica el cajero, así que nadie cobraría ese pedido.
 */
@TestPropertySource(properties = "app.pagos.metodos-habilitados=EFECTIVO,TRANSFERENCIA,TARJETA")
class TarjetaEnDomicilioIntegrationTest extends AbstractIntegracionApi {

    private String adminToken;
    private String clienteToken;

    @BeforeEach
    void preparar() {
        habilitarCoberturaDomicilioParaPruebas();
        adminToken = tokenAdmin();
        clienteToken = tokenCliente("cliente_tarjeta_dom", "claveTar123");
    }

    @Test
    void unDomicilioNoSePuedePagarConTarjetaPeroUnRetiroSi() throws Exception {
        long productoId = crearProducto();
        long direccionId = crearDireccion();

        pedido("TAR-D-" + System.nanoTime(), "TARJETA", "DOMICILIO", direccionId, productoId)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(containsString("domicilio")));
        pedido("TAR-R-" + System.nanoTime(), "TARJETA", "RETIRAR", null, productoId).andExpect(status().isOk());
        pedido("TAR-E-" + System.nanoTime(), "EFECTIVO", "DOMICILIO", direccionId, productoId).andExpect(status().isOk());
    }

    private org.springframework.test.web.servlet.ResultActions pedido(String codigo, String metodoPago, String entrega,
                                                                      Long direccionId, long productoId) throws Exception {
        String direccion = direccionId != null ? "\"direccionId\":" + direccionId + "," : "";
        return mockMvc.perform(post("/api/v1/clientes/pedidos")
                .header("Authorization", "Bearer " + clienteToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"codigo":"%s","metodoPago":"%s","metodoEntrega":"%s",%s"idempotencyKey":"idem-%s",
                         "items":[{"productoId":%d,"cantidad":1,"extraIds":[],"ingredientesRemovidos":[]}]}
                        """.formatted(codigo, metodoPago, entrega, direccion, codigo, productoId)));
    }

    private long crearDireccion() throws Exception {
        String body = mockMvc.perform(post("/api/v1/clientes/direcciones")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"etiqueta":"Casa-%d","direccion":"Av. Siempre Viva 742","telefono":"0999999999","lat":-0.160653,"lng":-78.467834}
                                """.formatted(System.nanoTime())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).path("id").asLong();
    }

    private long crearProducto() throws Exception {
        String body = mockMvc.perform(post("/api/v1/productos")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nombre":"ProdTarDom-%d","precio":6.00,"extraIds":[],"ingredientes":["cebolla"]}
                                """.formatted(System.nanoTime())))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).path("id").asLong();
    }
}

package com.restaurante.comandas;

import com.restaurante.AbstractIntegracionApi;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Rol IMPRESION (agente de impresión) y reimpresión de comandas por el cajero. */
class RolImpresionIntegrationTest extends AbstractIntegracionApi {

    @Test
    void elAgenteConRolImpresionPuedeListarOrdenesPendientes() throws Exception {
        mockMvc.perform(get("/api/v1/comandas/impresion/pendientes")
                        .header("Authorization", "Bearer " + tokenConRol("agente_impresion", "IMPRESION")))
                .andExpect(status().isOk());
    }

    @Test
    void elAgenteNoPuedeReimprimirNiCobrar() throws Exception {
        String agente = tokenConRol("agente_impresion", "IMPRESION");
        long comandaId = crearComanda();

        mockMvc.perform(post("/api/v1/comandas/" + comandaId + "/reimprimir")
                        .header("Authorization", "Bearer " + agente))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/cobros/pedidos-app/por-cobrar")
                        .header("Authorization", "Bearer " + agente))
                .andExpect(status().isForbidden());
    }

    @Test
    void elCajeroPuedeReimprimir() throws Exception {
        long comandaId = crearComanda();

        mockMvc.perform(post("/api/v1/comandas/" + comandaId + "/reimprimir")
                        .header("Authorization", "Bearer " + tokenConRol("cajero_impresion", "CAJERO")))
                .andExpect(status().isOk());
    }

    /** Crea (si no existe) un usuario con el rol dado y devuelve su token. */
    private String tokenConRol(String username, String rol) throws Exception {
        if ("IMPRESION".equals(rol)) {
            // El panel rechaza el rol técnico IMPRESION (UsuarioService.exigirRolAsignable): se crea directo en la BD.
            if (!usuarioRepository.existsByUsername(username)) {
                var rolImpresion = rolRepository.findByCodigo("IMPRESION").orElseThrow();
                usuarioRepository.save(new com.restaurante.usuarios.domain.Usuario(
                        username, passwordEncoder.encode("clave123"), username, rolImpresion));
            }
            return loginToken(username, "clave123");
        }
        mockMvc.perform(post("/api/v1/usuarios")
                        .header("Authorization", "Bearer " + tokenAdmin())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"%s","nombre":"%s","password":"clave123","rolCodigo":"%s"}
                                """.formatted(username, username, rol)))
                .andExpect(result -> {
                    int status = result.getResponse().getStatus();
                    if (status != 201 && status != 409) {
                        throw new AssertionError("Esperaba 201 o 409 al crear " + username + ", fue " + status);
                    }
                });
        return loginToken(username, "clave123");
    }

    /** Un pedido de salón confirmado con un producto con área; devuelve el id de su comanda. */
    private long crearComanda() throws Exception {
        String admin = tokenAdmin();
        String mesero = tokenMesero();
        long sufijo = System.nanoTime() % 100000;
        long area = crear(post("/api/v1/areas"), admin,
                "{\"nombre\":\"Impresion-%d\",\"descripcion\":\"área de prueba\"}".formatted(sufijo));
        long producto = crear(post("/api/v1/productos"), admin,
                "{\"nombre\":\"Plato-impr-%d\",\"precio\":5.00,\"areaId\":%d,\"extraIds\":[],\"ingredientes\":[]}"
                        .formatted(sufijo, area));
        long mesa = crear(post("/api/v1/mesas"), admin,
                "{\"numero\":%d,\"capacidad\":4}".formatted(40000 + sufijo));
        String codigo = "IMPR-" + System.nanoTime();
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
                return c.path("id").asLong();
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

package com.restaurante.delivery;

import com.restaurante.AbstractIntegracionApi;
import com.restaurante.SoporteRegistro;
import com.restaurante.delivery.domain.Coordenada;
import com.restaurante.delivery.domain.ResultadoRuta;
import com.restaurante.delivery.infrastructure.OrsClient;
import com.restaurante.usuarios.EmisorCorreo;
import com.restaurante.usuarios.domain.Usuario;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;

import java.util.List;
import java.util.Optional;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Flujo del domicilio con despacho y PIN: el repartidor ve los pedidos ENVIADOS, los toma (una sola persona
 * gana), puede soltarlos mientras no salió a ruta, tiene un tope de pedidos sin entregar y entrega con el
 * PIN que le dice el cliente. El PIN nunca aparece en lo que ve el repartidor o el administrador. ORS está
 * MOCKEADO.
 */
class DeliveryTomarPedidoIntegrationTest extends AbstractIntegracionApi {

    @MockitoBean
    private EmisorCorreo emisorCorreo;

    @MockitoBean
    private OrsClient orsClient;

    @Autowired
    private com.restaurante.clientes.infrastructure.PedidoClienteRepository pedidoClienteRepository;

    @Autowired
    private com.restaurante.delivery.infrastructure.ParadaRepository paradaRepository;

    @Autowired
    private com.restaurante.delivery.application.ConfigRestauranteService configRestaurante;

    @BeforeEach
    void stubOrs() {
        habilitarCoberturaDomicilioParaPruebas();
        Mockito.reset(orsClient);
        Mockito.when(orsClient.geocodeDireccion(anyString()))
                .thenReturn(Optional.of(Coordenada.of(-0.19, -78.48)));
        configRestaurante.fijarCoordenadasManual(
                java.math.BigDecimal.valueOf(-0.180653),
                java.math.BigDecimal.valueOf(-78.467834), "test");
        Mockito.when(orsClient.calcularRuta(any(), any()))
                .thenReturn(new ResultadoRuta("geometria-fake", 1500, 600));
    }

    // ---- disponibles ----

    @Test
    void elRepartidorVeLosPedidosListosYEnviadosSinDatosPersonales() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido enviado = pedidoEnviado();
        Pedido listo = pedidoListo();
        Pedido transferenciaSinVerificar = pedidoListo("TRANSFERENCIA");

        String cuerpo = mockMvc.perform(get("/api/v1/delivery/pedidos-disponibles")
                        .header("Authorization", "Bearer " + r.token))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        Assertions.assertTrue(cuerpo.contains(enviado.codigo), "El pedido enviado debe estar disponible");
        Assertions.assertTrue(cuerpo.contains(listo.codigo), "Un pedido LISTO entra a la bolsa sin esperar el envío");
        Assertions.assertFalse(cuerpo.contains(transferenciaSinVerificar.codigo),
                "Una transferencia sin verificar en caja no está disponible");
        Assertions.assertFalse(cuerpo.toLowerCase().contains("telefono"), "No debe incluir el teléfono");
        Assertions.assertFalse(cuerpo.contains("0999999999"), "No debe incluir el teléfono");
        Assertions.assertFalse(cuerpo.contains(pinDe(enviado.id)), "No debe incluir el PIN");
    }

    @Test
    void unRepartidorSinHabilitarNoVeNiTomaPedidos() throws Exception {
        String cliente = tokenCliente("cliente_t3_sin_permiso", "claveCli123");
        mockMvc.perform(get("/api/v1/delivery/pedidos-disponibles")
                        .header("Authorization", "Bearer " + cliente))
                .andExpect(status().isForbidden());
    }

    // ---- tomar ----

    @Test
    void tomarCreaLaAsignacionYElPedidoDejaDeEstarDisponible() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido p = pedidoEnviado();

        mockMvc.perform(post("/api/v1/delivery/pedidos/{id}/tomar", p.id)
                        .header("Authorization", "Bearer " + r.token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ASIGNADA"))
                .andExpect(jsonPath("$.pedidoClienteId").value(p.id));

        String disponibles = mockMvc.perform(get("/api/v1/delivery/pedidos-disponibles")
                        .header("Authorization", "Bearer " + r.token))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Assertions.assertFalse(disponibles.contains(p.codigo));

        // Y ya aparece en sus entregas con los datos completos.
        mockMvc.perform(get("/api/v1/delivery/mis-entregas")
                        .header("Authorization", "Bearer " + r.token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.asignaciones[?(@.codigo == '" + p.codigo + "')].direccion")
                        .value(org.hamcrest.Matchers.hasItem("Av. Siempre Viva 742")));
    }

    @Test
    void seTomaUnPedidoListoSinQueNadieLoEnvie() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido listo = pedidoListo();

        mockMvc.perform(post("/api/v1/delivery/pedidos/{id}/tomar", listo.id)
                        .header("Authorization", "Bearer " + r.token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ASIGNADA"));
    }

    @Test
    void noSeTomaUnaTransferenciaSinVerificarEnCaja() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido transferencia = pedidoListo("TRANSFERENCIA");

        mockMvc.perform(post("/api/v1/delivery/pedidos/{id}/tomar", transferencia.id)
                        .header("Authorization", "Bearer " + r.token))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void dosRepartidoresTomanElMismoPedidoYSoloUnoGana() throws Exception {
        Repartidor a = repartidorConToken();
        Repartidor b = repartidorConToken();
        Pedido p = pedidoEnviado();

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch salida = new CountDownLatch(1);
        Callable<Integer> tomaA = () -> {
            salida.await();
            return mockMvc.perform(post("/api/v1/delivery/pedidos/{id}/tomar", p.id)
                    .header("Authorization", "Bearer " + a.token)).andReturn().getResponse().getStatus();
        };
        Callable<Integer> tomaB = () -> {
            salida.await();
            return mockMvc.perform(post("/api/v1/delivery/pedidos/{id}/tomar", p.id)
                    .header("Authorization", "Bearer " + b.token)).andReturn().getResponse().getStatus();
        };
        Future<Integer> fa = pool.submit(tomaA);
        Future<Integer> fb = pool.submit(tomaB);
        salida.countDown();
        int sa = fa.get();
        int sb = fb.get();
        pool.shutdown();

        List<Integer> estados = List.of(sa, sb).stream().sorted().toList();
        Assertions.assertEquals(List.of(200, 409), estados, "Uno toma (200) y el otro recibe 409");
    }

    @Test
    void ningunRepartidorPuedeTenerMasPedidosSinEntregarQueElTope() throws Exception {
        Repartidor r = repartidorConToken();
        for (int i = 0; i < 3; i++) {
            Pedido p = pedidoEnviado();
            mockMvc.perform(post("/api/v1/delivery/pedidos/{id}/tomar", p.id)
                            .header("Authorization", "Bearer " + r.token))
                    .andExpect(status().isOk());
        }
        Pedido cuarto = pedidoEnviado();

        mockMvc.perform(post("/api/v1/delivery/pedidos/{id}/tomar", cuarto.id)
                        .header("Authorization", "Bearer " + r.token))
                .andExpect(status().isUnprocessableEntity());
    }

    // ---- soltar ----

    @Test
    void soltarLiberaElPedidoYVuelveAEstarDisponible() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido p = pedidoEnviado();
        mockMvc.perform(post("/api/v1/delivery/pedidos/{id}/tomar", p.id)
                .header("Authorization", "Bearer " + r.token)).andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/delivery/pedidos/{id}/soltar", p.id)
                        .header("Authorization", "Bearer " + r.token))
                .andExpect(status().isNoContent());

        String disponibles = mockMvc.perform(get("/api/v1/delivery/pedidos-disponibles")
                        .header("Authorization", "Bearer " + r.token))
                .andReturn().getResponse().getContentAsString();
        Assertions.assertTrue(disponibles.contains(p.codigo), "Soltado, vuelve a estar disponible");
    }

    @Test
    void soloElDuenoSueltaYNoSeSueltaUnPedidoYaEnUnRecorrido() throws Exception {
        Repartidor dueno = repartidorConToken();
        Repartidor otro = repartidorConToken();
        Pedido p = pedidoEnviado();
        long asignacionId = tomar(dueno.token, p.id);

        mockMvc.perform(post("/api/v1/delivery/pedidos/{id}/soltar", p.id)
                        .header("Authorization", "Bearer " + otro.token))
                .andExpect(status().isForbidden());

        crearRecorrido(dueno.token, List.of(asignacionId));
        mockMvc.perform(post("/api/v1/delivery/pedidos/{id}/soltar", p.id)
                        .header("Authorization", "Bearer " + dueno.token))
                .andExpect(status().isUnprocessableEntity());
    }

    // ---- entrega con PIN ----

    @Test
    void entregarConElPinCorrectoDejaElPedidoEntregado() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido p = pedidoEnviado();
        long paradaId = paradaListaParaEntregar(r, p);

        entregarConPin(r.token, paradaId, "k-1", pinDe(p.id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ENTREGADA"));

        Assertions.assertEquals("ENTREGADO", estadoPedido(p.id));
    }

    @Test
    void unPinIncorrectoSeRechazaYCuentaElIntentoAunqueLaPeticionFalle() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido p = pedidoEnviado();
        long paradaId = paradaListaParaEntregar(r, p);

        entregarConPin(r.token, paradaId, "k-1", otroPin(pinDe(p.id)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("Te quedan 4 intentos")));

        Assertions.assertEquals(1, pedidoClienteRepository.findById(p.id).orElseThrow().getIntentosPin());
        Assertions.assertEquals("ENVIADO", estadoPedido(p.id));
    }

    @Test
    void sinPinOConPinMalFormadoSeRechazaSinGastarIntentos() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido p = pedidoEnviado();
        long paradaId = paradaListaParaEntregar(r, p);

        mockMvc.perform(post("/api/v1/delivery/paradas/{id}/entregada", paradaId)
                        .header("Authorization", "Bearer " + r.token))
                .andExpect(status().isUnprocessableEntity());
        entregarConPin(r.token, paradaId, "k-2", "12a4").andExpect(status().isUnprocessableEntity());
        entregarConPin(r.token, paradaId, "k-3", "123").andExpect(status().isUnprocessableEntity());

        Assertions.assertEquals(0, pedidoClienteRepository.findById(p.id).orElseThrow().getIntentosPin());
    }

    @Test
    void alQuintoFalloSeBloqueaYElAdministradorLoRestablece() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido p = pedidoEnviado();
        long paradaId = paradaListaParaEntregar(r, p);
        String correcto = pinDe(p.id);

        for (int i = 0; i < 4; i++) {
            entregarConPin(r.token, paradaId, "k-" + i, otroPin(correcto))
                    .andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("Te quedan " + (4 - i) + " intentos")));
        }
        // El quinto fallo ya avisa que quedó bloqueado (no "te quedan 0 intentos").
        entregarConPin(r.token, paradaId, "k-4", otroPin(correcto))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("bloqueado")));
        // Bloqueado: ni siquiera el PIN correcto entrega.
        entregarConPin(r.token, paradaId, "k-ok", correcto)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("bloqueado")));
        Assertions.assertEquals("ENVIADO", estadoPedido(p.id));

        // El repartidor no puede restablecerlo; el administrador sí.
        mockMvc.perform(post("/api/v1/delivery/asignaciones/{id}/restablecer-pin", p.id)
                        .header("Authorization", "Bearer " + r.token))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/delivery/asignaciones/{id}/restablecer-pin", p.id)
                        .header("Authorization", "Bearer " + tokenAdmin()))
                .andExpect(status().isNoContent());

        entregarConPin(r.token, paradaId, "k-nuevo", pinDe(p.id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ENTREGADA"));
        Assertions.assertEquals("ENTREGADO", estadoPedido(p.id));
    }

    @Test
    void reintentarUnaEntregaYaHechaNoPideElPin() throws Exception {
        Repartidor r = repartidorConToken();
        Pedido p = pedidoEnviado();
        long paradaId = paradaListaParaEntregar(r, p);
        entregarConPin(r.token, paradaId, "k-1", pinDe(p.id)).andExpect(status().isOk());

        // Se perdió la respuesta y la app reintenta, aunque sea sin el PIN: éxito.
        mockMvc.perform(post("/api/v1/delivery/paradas/{id}/entregada", paradaId)
                        .header("Authorization", "Bearer " + r.token)
                        .header("Idempotency-Key", "k-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ENTREGADA"));
    }

    @Test
    void elPinNoApareceEnLoQueVenElRepartidorNiElAdministrador() throws Exception {
        Repartidor r = repartidorConToken();
        String admin = tokenAdmin();
        Pedido p = pedidoEnviado();
        long paradaId = paradaListaParaEntregar(r, p);
        String pin = pinDe(p.id);

        List<String> respuestas = List.of(
                mockMvc.perform(get("/api/v1/delivery/mis-entregas").header("Authorization", "Bearer " + r.token))
                        .andReturn().getResponse().getContentAsString(),
                mockMvc.perform(get("/api/v1/delivery/asignaciones").header("Authorization", "Bearer " + admin))
                        .andReturn().getResponse().getContentAsString(),
                mockMvc.perform(get("/api/v1/delivery/asignaciones/pendientes-de-asignar")
                        .header("Authorization", "Bearer " + admin)).andReturn().getResponse().getContentAsString(),
                mockMvc.perform(get("/api/v1/delivery/confirmaciones/pendientes")
                        .header("Authorization", "Bearer " + admin)).andReturn().getResponse().getContentAsString(),
                entregarConPin(r.token, paradaId, "k-1", pin).andReturn().getResponse().getContentAsString());
        for (String cuerpo : respuestas) {
            Assertions.assertFalse(cuerpo.contains("\"" + pin + "\""), "Una respuesta contiene el PIN");
            Assertions.assertFalse(cuerpo.toLowerCase().contains("\"pin"), "Una respuesta tiene un campo de PIN");
        }
    }

    // ---- el administrador sigue pudiendo asignar ----

    @Test
    void elAdministradorAsignaUnPedidoEnviadoOListoYLosVeComoPendientes() throws Exception {
        String admin = tokenAdmin();
        Repartidor r = repartidorConToken();
        Pedido enviado = pedidoEnviado();
        Pedido listo = pedidoListo();

        String pendientes = mockMvc.perform(get("/api/v1/delivery/asignaciones/pendientes-de-asignar")
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Assertions.assertTrue(pendientes.contains(enviado.codigo));
        Assertions.assertTrue(pendientes.contains(listo.codigo));

        for (Pedido p : List.of(enviado, listo)) {
            mockMvc.perform(post("/api/v1/delivery/asignaciones")
                            .header("Authorization", "Bearer " + admin)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"pedidoClienteId":%d,"repartidorId":%d}
                                    """.formatted(p.id, r.id)))
                    .andExpect(status().isCreated());
        }
    }

    // ---- helpers ----

    private record Repartidor(long usuarioId, long id, String token) {
    }

    private record Pedido(long id, String codigo) {
    }

    private String otroPin(String pin) {
        return "0000".equals(pin) ? "1111" : "0000";
    }

    private String pinDe(long pedidoId) {
        return pedidoClienteRepository.findById(pedidoId).orElseThrow().getPinEntrega();
    }

    private String estadoPedido(long pedidoId) {
        return pedidoClienteRepository.findById(pedidoId).orElseThrow().getEstado().name();
    }

    private ResultActions entregarConPin(String token, long paradaId, String key, String pin) throws Exception {
        return mockMvc.perform(post("/api/v1/delivery/paradas/{id}/entregada", paradaId)
                .header("Authorization", "Bearer " + token)
                .header("Idempotency-Key", key)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"pin\":\"" + pin + "\"}"));
    }

    /** El repartidor toma el pedido, crea el recorrido individual y lo inicia; devuelve la parada. */
    private long paradaListaParaEntregar(Repartidor r, Pedido p) throws Exception {
        long asignacionId = tomar(r.token, p.id);
        long recorridoId = crearRecorrido(r.token, List.of(asignacionId));
        mockMvc.perform(post("/api/v1/delivery/recorridos/{id}/iniciar", recorridoId)
                        .header("Authorization", "Bearer " + r.token))
                .andExpect(status().isOk());
        return paradaRepository.findByRecorridoIdOrderByOrdenAsc(recorridoId).get(0).getId();
    }

    private long tomar(String token, long pedidoId) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/delivery/pedidos/{id}/tomar", pedidoId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).path("asignacionId").asLong();
    }

    private long crearRecorrido(String token, List<Long> asignacionIds) throws Exception {
        String ids = asignacionIds.stream().map(String::valueOf)
                .collect(java.util.stream.Collectors.joining(","));
        MvcResult res = mockMvc.perform(post("/api/v1/delivery/recorridos")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"tipo":"INDIVIDUAL","asignacionIds":[%s]}
                                """.formatted(ids)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).path("recorridoId").asLong();
    }

    /** Registra un repartidor, lo habilita, verifica su correo y devuelve su token y ids. */
    private Repartidor repartidorConToken() throws Exception {
        String admin = tokenAdmin();
        long semilla = System.nanoTime();
        String correo = "repartidor_t3_" + Math.abs(semilla) + "@test.com";
        String celular = SoporteRegistro.celular(semilla);
        String password = "Clave#123";
        crearRepartidorSinHabilitar(correo, "Repartidor T3", celular, password);
        Usuario usuario = usuarioRepository.findByUsername(correo).orElseThrow();
        usuario.marcarEmailVerificado();
        usuarioRepository.save(usuario);
        long usuarioId = usuario.getId();
        mockMvc.perform(post("/api/v1/delivery/repartidores/{usuarioId}/habilitar", usuarioId)
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk());
        MvcResult res = mockMvc.perform(get("/api/v1/delivery/repartidores")
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andReturn();
        long repartidorId = -1;
        for (JsonNode n : objectMapper.readTree(res.getResponse().getContentAsString())) {
            if (n.path("usuarioId").asLong() == usuarioId) {
                repartidorId = n.path("id").asLong();
            }
        }
        return new Repartidor(usuarioId, repartidorId, loginToken(correo, password));
    }

    /** Pedido a domicilio confirmado, en preparación y LISTO (todavía sin enviar). */
    private Pedido pedidoListo() throws Exception {
        return pedidoListo("EFECTIVO");
    }

    private Pedido pedidoListo(String metodoPago) throws Exception {
        String cliente = tokenCliente("cliente_t3", "claveCli123");
        String admin = tokenAdmin();
        long productoId = crearProducto(admin, "ProdT3-" + System.nanoTime(), "12.00");
        long direccionId = crearDireccion(cliente);
        String codigo = "CLI-T3-" + System.nanoTime();
        String idem = "idem-t3-" + System.nanoTime();
        mockMvc.perform(post("/api/v1/clientes/pedidos")
                        .header("Authorization", "Bearer " + cliente)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"codigo":"%s","metodoPago":"%s","metodoEntrega":"DOMICILIO",
                                 "direccionId":%d,"idempotencyKey":"%s",
                                 "items":[{"productoId":%d,"cantidad":1,"extraIds":[],"ingredientesRemovidos":[]}]}
                                """.formatted(codigo, metodoPago, direccionId, idem, productoId)))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/confirmar")
                        .header("Authorization", "Bearer " + cliente)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"idempotencyKey":"%s"}
                                """.formatted(idem)))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/en-preparacion")
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/listo")
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk());
        long id = pedidoClienteRepository.findByCodigo(codigo).orElseThrow().getId();
        return new Pedido(id, codigo);
    }

    /** Pedido LISTO que cocina o el mesero envían para entrega. */
    private Pedido pedidoEnviado() throws Exception {
        Pedido p = pedidoListo();
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + p.codigo + "/despachar")
                        .header("Authorization", "Bearer " + tokenMesero()))
                .andExpect(status().isOk());
        return p;
    }

    private long crearDireccion(String clienteToken) throws Exception {
        MvcResult dirRes = mockMvc.perform(post("/api/v1/clientes/direcciones")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"etiqueta":"Casa-%d","direccion":"Av. Siempre Viva 742","telefono":"0999999999","observaciones":"azul","lat":-0.160653,"lng":-78.467834}
                                """.formatted(System.nanoTime())))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(dirRes.getResponse().getContentAsString()).path("id").asLong();
    }

    private long crearProducto(String admin, String nombre, String precio) throws Exception {
        String body = mockMvc.perform(post("/api/v1/productos")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nombre":"%s","precio":%s,"extraIds":[],"ingredientes":["cebolla"]}
                                """.formatted(nombre, precio)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).path("id").asLong();
    }
}

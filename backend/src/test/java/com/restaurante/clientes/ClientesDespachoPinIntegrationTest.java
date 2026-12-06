package com.restaurante.clientes;

import com.restaurante.AbstractIntegracionApi;
import com.restaurante.clientes.domain.EstadoPedidoCliente;
import com.restaurante.clientes.domain.PedidoCliente;
import com.restaurante.clientes.infrastructure.PedidoClienteRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Domicilio: despacho ("enviado para entrega"), PIN de entrega visible solo para su dueño y comprobación
 * del PIN con conteo de intentos.
 */
class ClientesDespachoPinIntegrationTest extends AbstractIntegracionApi {

    @Autowired
    private PedidoClienteRepository pedidoRepository;
    @Autowired
    private Clientes clientes;
    @Autowired
    private TransactionTemplate transacciones;

    private String adminToken;
    private String meseroToken;
    private String clienteToken;
    private String otroClienteToken;

    @BeforeEach
    void preparar() {
        habilitarCoberturaDomicilioParaPruebas();
        adminToken = tokenAdmin();
        meseroToken = tokenMesero();
        clienteToken = tokenCliente("cliente_desp", "claveDesp123");
        otroClienteToken = tokenCliente("cliente_desp_ajeno", "claveDesp123");
    }

    // ---- despacho ----

    @Test
    void despacharUnDomicilioListoLoPasaAEnviadoYEsIdempotente() throws Exception {
        String codigo = domicilioListo();

        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/despachar")
                        .header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ENVIADO"));

        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/despachar")
                        .header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ENVIADO"));
    }

    @Test
    void despacharUnRetiroOUnPedidoQueNoEstaListoEs422() throws Exception {
        String retiro = pedidoConfirmado("RETIRAR");
        enPreparacionYListo(retiro);
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + retiro + "/despachar")
                        .header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isUnprocessableEntity());

        String sinPreparar = pedidoConfirmado("DOMICILIO");
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + sinPreparar + "/despachar")
                        .header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void sinElPermisoDeDespacharSeRechaza() throws Exception {
        String codigo = domicilioListo();
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/despachar")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isForbidden());
    }

    // ---- PIN visible solo para el dueño ----

    @Test
    void elDuenoVeSuPinYNadieMasLoVe() throws Exception {
        String codigo = pedidoConfirmado("DOMICILIO");

        String cuerpo = mockMvc.perform(get("/api/v1/clientes/pedidos/" + codigo + "/pin-entrega")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bloqueado").value(false))
                .andReturn().getResponse().getContentAsString();
        String pin = objectMapper.readTree(cuerpo).path("pin").asText();
        assertTrue(pin.matches("\\d{4}"), "PIN: " + pin);
        assertEquals(pedidoRepository.findByCodigo(codigo).orElseThrow().getPinEntrega(), pin);

        // Otro cliente: 404, sin delatar que el código existe.
        mockMvc.perform(get("/api/v1/clientes/pedidos/" + codigo + "/pin-entrega")
                        .header("Authorization", "Bearer " + otroClienteToken))
                .andExpect(status().isNotFound());
        // El personal no tiene este endpoint.
        mockMvc.perform(get("/api/v1/clientes/pedidos/" + codigo + "/pin-entrega")
                        .header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void unRetiroNoTienePin() throws Exception {
        String codigo = pedidoConfirmado("RETIRAR");
        mockMvc.perform(get("/api/v1/clientes/pedidos/" + codigo + "/pin-entrega")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isNotFound());
    }

    @Test
    void elPinNoApareceEnNingunaOtraRespuesta() throws Exception {
        String codigo = domicilioListo();
        String pin = pedidoRepository.findByCodigo(codigo).orElseThrow().getPinEntrega();
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/despachar")
                        .header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isOk());

        // Respuesta del propio pedido (snapshot) e historial del dueño.
        String snapshot = mockMvc.perform(get("/api/v1/clientes/pedidos/" + codigo)
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pinEntrega").doesNotExist())
                .andExpect(jsonPath("$.pin").doesNotExist())
                .andReturn().getResponse().getContentAsString();
        assertFalse(snapshot.contains("\"" + pin + "\""), "El snapshot no debe contener el PIN");

        String historial = mockMvc.perform(get("/api/v1/clientes/historial")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertFalse(historial.contains("\"" + pin + "\""), "El historial no debe contener el PIN");

        // Lista del mostrador (personal).
        String lista = mockMvc.perform(get("/api/v1/clientes/operacion/pedidos?estado=ENVIADO&entrega=DOMICILIO")
                        .header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertTrue(lista.contains(codigo), "El pedido enviado debe aparecer en la lista del mostrador");
        assertFalse(lista.contains("\"" + pin + "\""), "La lista del mostrador no debe contener el PIN");
        assertFalse(lista.toLowerCase().contains("\"pin"), "Campos de PIN en la lista: " + lista);
    }

    @Test
    void despuesDeEntregarElPinYaNoEstaVigente() throws Exception {
        String codigo = domicilioListo();
        long id = pedidoRepository.findByCodigo(codigo).orElseThrow().getId();

        clientes.entregarPorRepartidor(id);

        assertEquals(EstadoPedidoCliente.ENTREGADO, pedidoRepository.findByCodigo(codigo).orElseThrow().getEstado());
        mockMvc.perform(get("/api/v1/clientes/pedidos/" + codigo + "/pin-entrega")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isNotFound());
        // Idempotente.
        clientes.entregarPorRepartidor(id);
    }

    // ---- comprobación del PIN ----

    @Test
    void unPinCorrectoNoCuentaIntentosYUnoIncorrectoSi() throws Exception {
        String codigo = domicilioListo();
        PedidoCliente pedido = pedidoRepository.findByCodigo(codigo).orElseThrow();
        long id = pedido.getId();
        String correcto = pedido.getPinEntrega();

        VerificacionPin mal = clientes.verificarPin(id, otroPin(correcto));
        assertEquals(ResultadoPin.INCORRECTO, mal.resultado());
        assertEquals(4, mal.intentosRestantes());

        VerificacionPin bien = clientes.verificarPin(id, correcto);
        assertEquals(ResultadoPin.CORRECTO, bien.resultado());
        assertEquals(4, bien.intentosRestantes());
        assertEquals(1, pedidoRepository.findByCodigo(codigo).orElseThrow().getIntentosPin());
    }

    @Test
    void alQuintoFalloQuedaBloqueadoIncluidoElPinCorrecto() throws Exception {
        String codigo = domicilioListo();
        PedidoCliente pedido = pedidoRepository.findByCodigo(codigo).orElseThrow();
        long id = pedido.getId();
        String correcto = pedido.getPinEntrega();

        for (int i = 1; i <= 5; i++) {
            VerificacionPin v = clientes.verificarPin(id, otroPin(correcto));
            assertEquals(ResultadoPin.INCORRECTO, v.resultado());
            assertEquals(5 - i, v.intentosRestantes());
        }

        assertEquals(ResultadoPin.BLOQUEADO, clientes.verificarPin(id, correcto).resultado());
        assertEquals(ResultadoPin.BLOQUEADO, clientes.verificarPin(id, otroPin(correcto)).resultado());

        mockMvc.perform(get("/api/v1/clientes/pedidos/" + codigo + "/pin-entrega")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bloqueado").value(true));
    }

    @Test
    void elIntentoFallidoSobreviveAunqueQuienLlamaRevierta() {
        String codigo = domicilioListoSinHttp();
        PedidoCliente pedido = pedidoRepository.findByCodigo(codigo).orElseThrow();
        long id = pedido.getId();
        String correcto = pedido.getPinEntrega();

        transacciones.execute(estado -> {
            assertEquals(ResultadoPin.INCORRECTO, clientes.verificarPin(id, otroPin(correcto)).resultado());
            estado.setRollbackOnly();
            return null;
        });

        assertEquals(1, pedidoRepository.findByCodigo(codigo).orElseThrow().getIntentosPin());
    }

    @Test
    void intentosSimultaneosNoSeSaltanElLimite() throws Exception {
        String codigo = domicilioListo();
        PedidoCliente pedido = pedidoRepository.findByCodigo(codigo).orElseThrow();
        long id = pedido.getId();
        String incorrecto = otroPin(pedido.getPinEntrega());

        int hilos = 12;
        ExecutorService pool = Executors.newFixedThreadPool(hilos);
        CountDownLatch salida = new CountDownLatch(1);
        List<Future<VerificacionPin>> resultados = new ArrayList<>();
        for (int i = 0; i < hilos; i++) {
            resultados.add(pool.submit(() -> {
                salida.await();
                return clientes.verificarPin(id, incorrecto);
            }));
        }
        salida.countDown();
        int incorrectos = 0;
        int bloqueados = 0;
        for (Future<VerificacionPin> f : resultados) {
            ResultadoPin r = f.get().resultado();
            if (r == ResultadoPin.INCORRECTO) incorrectos++;
            if (r == ResultadoPin.BLOQUEADO) bloqueados++;
        }
        pool.shutdown();

        assertEquals(PedidoCliente.MAX_INTENTOS_PIN, incorrectos, "Solo cinco intentos se cuentan");
        assertEquals(hilos - PedidoCliente.MAX_INTENTOS_PIN, bloqueados);
        assertEquals(PedidoCliente.MAX_INTENTOS_PIN, pedidoRepository.findByCodigo(codigo).orElseThrow().getIntentosPin());
    }

    @Test
    void restablecerElPinReiniciaLosIntentosYDaUnPinNuevo() throws Exception {
        String codigo = domicilioListo();
        PedidoCliente pedido = pedidoRepository.findByCodigo(codigo).orElseThrow();
        long id = pedido.getId();
        for (int i = 0; i < 5; i++) {
            clientes.verificarPin(id, otroPin(pedido.getPinEntrega()));
        }
        assertEquals(ResultadoPin.BLOQUEADO, clientes.verificarPin(id, pedido.getPinEntrega()).resultado());

        clientes.restablecerPin(id);

        PedidoCliente restablecido = pedidoRepository.findByCodigo(codigo).orElseThrow();
        assertEquals(0, restablecido.getIntentosPin());
        assertEquals(ResultadoPin.CORRECTO, clientes.verificarPin(id, restablecido.getPinEntrega()).resultado());
        mockMvc.perform(get("/api/v1/clientes/pedidos/" + codigo + "/pin-entrega")
                        .header("Authorization", "Bearer " + clienteToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bloqueado").value(false))
                .andExpect(jsonPath("$.pin").value(restablecido.getPinEntrega()));
    }

    // ---- helpers ----

    private String otroPin(String pin) {
        String candidato = "0000".equals(pin) ? "1111" : "0000";
        assertNotEquals(pin, candidato);
        return candidato;
    }

    private String domicilioListo() throws Exception {
        String codigo = pedidoConfirmado("DOMICILIO");
        enPreparacionYListo(codigo);
        return codigo;
    }

    private String domicilioListoSinHttp() {
        try {
            return domicilioListo();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private void enPreparacionYListo(String codigo) throws Exception {
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/en-preparacion")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/listo")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
    }

    /** Crea un pedido del cliente y lo confirma (queda CONFIRMADO, con PIN si es domicilio). */
    private String pedidoConfirmado(String metodoEntrega) throws Exception {
        long productoId = crearProducto("ProdDesp-" + System.nanoTime(), "10.00");
        String codigo = "DESP-" + System.nanoTime();
        String idem = "idem-" + codigo;
        String direccion = "DOMICILIO".equals(metodoEntrega) ? "\"direccionId\":" + crearDireccion() + "," : "";

        mockMvc.perform(post("/api/v1/clientes/pedidos")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "codigo":"%s",
                                  "metodoPago":"EFECTIVO",
                                  "metodoEntrega":"%s",
                                  %s
                                  "idempotencyKey":"%s",
                                  "items":[{"productoId":%d,"cantidad":1,"extraIds":[],"ingredientesRemovidos":[]}]
                                }
                                """.formatted(codigo, metodoEntrega, direccion, idem, productoId)))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/v1/clientes/pedidos/" + codigo + "/confirmar")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"idempotencyKey":"%s"}
                                """.formatted(idem)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("CONFIRMADO"));
        return codigo;
    }

    private long crearDireccion() throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/clientes/direcciones")
                        .header("Authorization", "Bearer " + clienteToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"etiqueta":"Casa-%d","direccion":"Calle 123","telefono":"0999999999","observaciones":"azul","lat":-0.160653,"lng":-78.467834}
                                """.formatted(System.nanoTime())))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).path("id").asLong();
    }

    private long crearProducto(String nombre, String precio) throws Exception {
        String body = mockMvc.perform(post("/api/v1/productos")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nombre":"%s","precio":%s,"extraIds":[],"ingredientes":["cebolla"]}
                                """.formatted(nombre, precio)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).path("id").asLong();
    }
}

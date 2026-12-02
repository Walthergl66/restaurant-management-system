package com.restaurante.comandas;

import com.restaurante.AbstractIntegracionApi;
import com.restaurante.comandas.application.ComandaService;
import com.restaurante.comandas.domain.Comanda;
import com.restaurante.comandas.infrastructure.ComandaRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;

import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Comandas: una por área al confirmar, órdenes de impresión idempotentes y
 * estados de cocina que avanzan al pedido.
 */
class ComandasIntegrationTest extends AbstractIntegracionApi {

    private String cocineroToken;
    private String meseroToken;
    private String administradorToken;
    private static final AtomicInteger MESA_BASE = new AtomicInteger(20000);

    @Autowired
    private ComandaRepository comandaRepository;

    @Autowired
    private ComandaService comandaService;

    @Autowired
    private TransactionTemplate transacciones;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void preparar() {
        administradorToken = tokenAdmin();
        meseroToken = tokenMesero();
        cocineroToken = tokenEmpleadoCocina("cocina_test");
    }

    @Test
    void confirmarGeneraUnaComandaPorAreaYOrdenDeImpresion() throws Exception {
        long areaCocina = crearArea("Cocina");
        long areaBarra = crearArea("Barra");
        long productoA = crearProductoConArea("Lomo Saltado", "11.00", areaCocina, List.of("sin ají"));
        long productoB = crearProductoConArea("Jugo Natural", "3.00", areaBarra);

        long mesaId = crearMesa();
        String codigo = "CMD-" + System.nanoTime();
        crearBorrador(mesaId, codigo);
        postItem(codigo, productoA, 2, null, null, null);
        postItem(codigo, productoA, 1, null, null, null);
        postItem(codigo, productoA, 1, null, "Sin ají", null);
        postItem(codigo, productoB, 1, null, null, "con hielo");

        confirmar(codigo, "key-comandas-1");

        // Comandas: PENDIENTE (cocinero no las ha tocado) y líneas agregadas por producto
        JsonNode comandas = buscar(codigo, null);
        assertEquals(2, comandas.size(), "una comanda por área");
        JsonNode comandaCocina = buscarPorArea(comandas, areaCocina);
        assertEquals("PENDIENTE", comandaCocina.path("estado").asText());
        assertEquals(codigo, comandaCocina.path("pedidoCodigo").asText());
        JsonNode lineas = comandaCocina.path("lineas");
        assertEquals(2, lineas.size(), "1+2 sin variación se agrupan; la variación queda aparte");
        JsonNode agrupada = lineas.get(0);
        assertTrue(agrupada.path("nombreProducto").asText().startsWith("Lomo Saltado"));
        assertEquals(3, agrupada.path("cantidad").asInt(), "1 + 2 = 3");
        assertTrue(lineas.toString().contains("Sin ají"));

        // Órdenes de impresión en el outbox
        assertEquals(2, buscarPendientes(codigo).size(), "una orden de impresión por comanda");
        JsonNode pendientes = buscarPendientes(codigo);
        assertTrue(pendientes.toString().contains("comanda.impresion"));
        assertTrue(pendientes.toString().contains("Barra"));
        assertTrue(pendientes.path(0).path("numeroComanda").isNumber());

        // El agente confirma la impresión: esa orden deja de entregarse
        long primera = pendientes.path(0).path("id").asLong();
        mockMvc.perform(post("/api/v1/comandas/impresion/" + primera + "/enviado")
                        .header("Authorization", "Bearer " + cocineroToken))
                .andExpect(status().isOk());
        assertEquals(1, buscarPendientes(codigo).size(), "la orden confirmada ya no es pendiente");
    }

    @Test
    void estadosDeCocinaAvanzanAlPedidoYLosEstadosSeFiltran() throws Exception {
        long area = crearArea("Parrilla");
        long producto = crearProductoConArea("Churrasco", "13.00", area);
        long mesaId = crearMesa();
        String codigo = "CMD-" + System.nanoTime();
        crearBorrador(mesaId, codigo);
        postItem(codigo, producto, 1, null, null, null);
        confirmar(codigo, "key-comandas-2");

        long comandaId = buscar(codigo, null).path(0).path("id").asLong();

        mockMvc.perform(post("/api/v1/comandas/" + comandaId + "/en-preparacion")
                        .header("Authorization", "Bearer " + cocineroToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("EN_PREPARACION"));

        // El pedido avanza en la misma operación
        mockMvc.perform(get("/api/v1/pedidos/" + codigo)
                        .header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("EN_PREPARACION"));

        assertEquals(1, buscar(codigo, "EN_PREPARACION").size());
        assertEquals(0, buscar(codigo, "PENDIENTE").size());

        mockMvc.perform(post("/api/v1/comandas/" + comandaId + "/listo")
                        .header("Authorization", "Bearer " + cocineroToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("LISTO"));

        mockMvc.perform(get("/api/v1/pedidos/" + codigo)
                        .header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("LISTO"));
    }

    /**
     * Un pedido genera una comanda por área. El pedido no puede estar listo
     * hasta que TODAS las áreas lo estén: si una sola comanda lo marcara,
     * el mesero vería el pedido listo con la otra cocina sin empezar.
     */
    @Test
    void elPedidoSoloAvanzaCuandoTodasLasAreasLoHacen() throws Exception {
        long parrilla = crearArea("Parrilla " + System.nanoTime() % 100000);
        long frituras = crearArea("Frituras " + System.nanoTime() % 100000);
        long productoParrilla = crearProductoConArea("Churrasco", "13.00", parrilla);
        long productoFrituras = crearProductoConArea("Papas fritas", "4.00", frituras);
        long mesaId = crearMesa();
        String codigo = "MULTI-" + System.nanoTime();
        crearBorrador(mesaId, codigo);
        postItem(codigo, productoParrilla, 1, null, null, null);
        postItem(codigo, productoFrituras, 1, null, null, null);
        confirmar(codigo, "key-multiarea");

        JsonNode comandas = buscar(codigo, null);
        assertEquals(2, comandas.size(), "Cada área debe tener su comanda: " + comandas);
        long comandaParrilla = buscarPorArea(comandas, parrilla).path("id").asLong();
        long comandaFrituras = buscarPorArea(comandas, frituras).path("id").asLong();

        // Una sola de las dos en preparación: el pedido aún no puede estarlo.
        marcar(comandaParrilla, "en-preparacion");
        assertEquals("CONFIRMADO", estadoPedido(codigo),
                "Con la otra área sin empezar, el pedido no puede estar en preparación");

        // Las dos en preparación: ahora sí.
        marcar(comandaFrituras, "en-preparacion");
        assertEquals("EN_PREPARACION", estadoPedido(codigo));

        // Una sola lista: todavía no.
        marcar(comandaParrilla, "listo");
        assertEquals("EN_PREPARACION", estadoPedido(codigo),
                "Con una área sin terminar, el pedido no puede estar listo");

        // Las dos: listo.
        marcar(comandaFrituras, "listo");
        assertEquals("LISTO", estadoPedido(codigo));
    }

    /**
     * Los extras de dos líneas se unen para agrupar; si el separador puede
     * aparecer dentro de un nombre, dos combinaciones distintas colapsan en
     * una sola línea de comanda y la cocina recibe menos platos de los pedidos.
     */
    @Test
    void extrasConComaNoSeConfundenConDosExtrasDistintos() throws Exception {
        long area = crearArea("Cocina " + System.nanoTime() % 100000);
        long producto = crearProductoConArea("Plato con extras", "9.00", area);
        long extraConComa = crearExtra("bebida,grande", "1.00");
        long extraBebida = crearExtra("bebida", "0.50");
        long extraGrande = crearExtra("grande", "0.50");
        long mesaId = crearMesa();
        String codigo = "EXTRAS-" + System.nanoTime();
        crearBorrador(mesaId, codigo);

        // Línea 1: un solo extra llamado "bebida,grande".
        postItemConExtras(codigo, producto, 1, List.of(extraConComa));
        // Línea 2: dos extras distintos, "bebida" y "grande".
        postItemConExtras(codigo, producto, 1, List.of(extraBebida, extraGrande));
        confirmar(codigo, "key-extras-" + System.nanoTime());

        JsonNode comanda = buscar(codigo, null).path(0);
        assertEquals(2, comanda.path("lineas").size(),
                "Son dos platos distintos y deben viajar en dos líneas: " + comanda);
    }

    /**
     * La pantalla de cocina pide solo lo activo: pendientes, en preparación y las listas
     * recientes. Una lista de hace más de la ventana (2 h) no debe volver a salir.
     */
    @Test
    void activasDevuelvePendientesPreparandoYListasRecientesPeroNoLasViejas() throws Exception {
        long area = crearArea("Activas " + System.nanoTime() % 100000);
        long producto = crearProductoConArea("Plato Activo", "9.00", area);
        long pendiente = comandaNueva(producto);
        long preparando = comandaNueva(producto);
        long listaReciente = comandaNueva(producto);
        long listaVieja = comandaNueva(producto);

        marcar(preparando, "en-preparacion");
        marcar(listaReciente, "en-preparacion");
        marcar(listaReciente, "listo");
        marcar(listaVieja, "en-preparacion");
        marcar(listaVieja, "listo");
        jdbc.update("UPDATE operaciones.comandas SET updated_at = now() - interval '3 hours' WHERE id = ?", listaVieja);

        JsonNode activas = listarActivas(area);
        List<Long> ids = new java.util.ArrayList<>();
        activas.forEach(c -> ids.add(c.path("id").asLong()));
        assertEquals(List.of(pendiente, preparando, listaReciente), ids,
                "pendiente, preparando y lista reciente, en orden; la lista vieja no aparece");
    }

    @Test
    void laComandaDeSalonTraeElNumeroDeMesaYElCanalSalon() throws Exception {
        long area = crearArea("Mesa en comanda " + System.nanoTime() % 100000);
        long producto = crearProductoConArea("Plato Mesa", "7.00", area);
        long mesaId = crearMesa();
        String codigo = "MESA-CMD-" + System.nanoTime();
        crearBorrador(mesaId, codigo);
        postItem(codigo, producto, 1, null, null, null);
        confirmar(codigo, "key-mesa-" + System.nanoTime());

        int numeroMesa = objectMapper.readTree(mockMvc.perform(get("/api/v1/mesas/" + mesaId)
                        .header("Authorization", "Bearer " + administradorToken))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("numero").asInt();

        JsonNode comanda = buscar(codigo, null).get(0);
        assertEquals(numeroMesa, comanda.path("mesaNumero").asInt());
        assertEquals("SALON", comanda.path("canal").asText());
        assertTrue(comanda.path("entrega").isMissingNode(), "un pedido de salón no tiene forma de entrega");
    }

    @Test
    void ordenDeImpresionIncluyeLineasMesaYCanal() throws Exception {
        long area = crearArea("Ticket " + System.nanoTime() % 100000);
        long productoA = crearProductoConArea("Plato Ticket", "9.00", area);
        long productoB = crearProductoConArea("Bebida Ticket", "2.00", area);
        long extra = crearExtra("queso ticket", "1.00");
        long mesaId = crearMesa();
        String codigo = "TICKET-" + System.nanoTime();
        crearBorrador(mesaId, codigo);
        postItem(codigo, productoA, 2, extra, null, "bien cocido");
        postItem(codigo, productoB, 1, null, null, null);
        confirmar(codigo, "key-ticket-" + System.nanoTime());

        int numeroMesa = objectMapper.readTree(mockMvc.perform(get("/api/v1/mesas/" + mesaId)
                        .header("Authorization", "Bearer " + administradorToken))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("numero").asInt();

        JsonNode orden = buscarPendientes(codigo).get(0);
        assertEquals("ORDEN", orden.path("tipo").asText());
        assertEquals("SALON", orden.path("canal").asText());
        assertEquals(numeroMesa, orden.path("mesaNumero").asInt());
        assertTrue(orden.path("entrega").isMissingNode());
        assertEquals(false, orden.path("reimpresion").asBoolean(true));
        JsonNode lineas = orden.path("lineas");
        assertEquals(2, lineas.size());
        JsonNode conExtra = lineas.get(0).path("nombreProducto").asText().startsWith("Plato Ticket")
                ? lineas.get(0) : lineas.get(1);
        assertEquals(2, conExtra.path("cantidad").asInt());
        assertTrue(conExtra.path("extras").asText().contains("Queso ticket"));
        assertEquals("bien cocido", conExtra.path("observaciones").asText());
    }

    @Test
    void laOrdenDeUnaCancelacionIndicaElTipo() throws Exception {
        long area = crearArea("Ticket cancel " + System.nanoTime() % 100000);
        long producto = crearProductoConArea("Plato Ticket Cancel", "10.00", area);
        long mesaId = crearMesa();
        String codigo = "TKT-CAN-" + System.nanoTime();
        crearBorrador(mesaId, codigo);
        long lineaId = itemId(postItemConRespuesta(codigo, producto, 2));
        confirmar(codigo, "key-tkt-can-" + System.nanoTime());
        solicitarAnulacion(codigo, lineaId, 1, "cambio de opinión");
        aprobarAnulacionDesdeMesa(codigo, lineaId);

        long cancelacion = comandaDe(codigo, "CANCELACION");
        int numero = objectMapper.readTree(mockMvc.perform(get("/api/v1/comandas/" + cancelacion)
                        .header("Authorization", "Bearer " + cocineroToken))
                .andReturn().getResponse().getContentAsString()).path("numeroComanda").asInt();
        JsonNode orden = null;
        for (JsonNode o : buscarPendientes(codigo)) {
            if (o.path("numeroComanda").asInt() == numero) {
                orden = o;
            }
        }
        assertTrue(orden != null, "la cancelación genera su orden de impresión");
        assertEquals("CANCELACION", orden.path("tipo").asText());
        assertEquals(1, orden.path("lineas").size());
    }

    @Test
    void reimprimirMarcaLaOrdenComoReimpresion() throws Exception {
        long area = crearArea("Ticket reimp " + System.nanoTime() % 100000);
        long producto = crearProductoConArea("Plato Reimp", "7.00", area);
        long mesaId = crearMesa();
        String codigo = "TKT-REIMP-" + System.nanoTime();
        crearBorrador(mesaId, codigo);
        postItem(codigo, producto, 1, null, null, null);
        confirmar(codigo, "key-tkt-reimp-" + System.nanoTime());
        long comandaId = buscar(codigo, null).path(0).path("id").asLong();

        mockMvc.perform(post("/api/v1/comandas/" + comandaId + "/reimprimir")
                        .header("Authorization", "Bearer " + cocineroToken))
                .andExpect(status().isOk());

        JsonNode pendientes = buscarPendientes(codigo);
        assertEquals(2, pendientes.size());
        long originales = 0;
        long reimpresas = 0;
        for (JsonNode o : pendientes) {
            if (o.path("reimpresion").asBoolean()) {
                reimpresas++;
            } else {
                originales++;
            }
            assertEquals(1, o.path("lineas").size());
        }
        assertEquals(1, originales);
        assertEquals(1, reimpresas);
    }

    /** "Listo" en una comanda de cancelación significa "enterado": no exige pasar por preparación. */
    @Test
    void laCancelacionSePuedeDarPorEnteradaSinPasarPorPreparacion() throws Exception {
        long area = crearArea("Enterado " + System.nanoTime() % 100000);
        long producto = crearProductoConArea("Plato Enterado", "10.00", area);
        long mesaId = crearMesa();
        String codigo = "ENT-" + System.nanoTime();
        crearBorrador(mesaId, codigo);
        long lineaId = itemId(postItemConRespuesta(codigo, producto, 2));
        confirmar(codigo, "key-ent-" + System.nanoTime());
        solicitarAnulacion(codigo, lineaId, 1, "cambio de opinión");
        aprobarAnulacionDesdeMesa(codigo, lineaId);

        long cancelacion = comandaDe(codigo, "CANCELACION");
        assertEquals("PENDIENTE", estadoComanda(cancelacion));
        marcar(cancelacion, "listo");
        assertEquals("LISTO", estadoComanda(cancelacion));
    }

    /** Crea un pedido de salón con una línea del producto y devuelve el id de su comanda (PENDIENTE). */
    private long comandaNueva(long productoId) throws Exception {
        long mesaId = crearMesa();
        String codigo = "ACT-" + System.nanoTime();
        crearBorrador(mesaId, codigo);
        postItem(codigo, productoId, 1, null, null, null);
        confirmar(codigo, "key-" + codigo);
        return comandaDe(codigo, "ORDEN");
    }

    private JsonNode listarActivas(long areaId) throws Exception {
        String cuerpo = mockMvc.perform(get("/api/v1/comandas?activas=true&areaId=" + areaId)
                        .header("Authorization", "Bearer " + cocineroToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(cuerpo);
    }

    private void postItemConExtras(String codigo, long productoId, int cantidad, List<Long> extraIds) throws Exception {
        String extras = extraIds.stream().map(String::valueOf).collect(Collectors.joining(","));
        mockMvc.perform(post("/api/v1/pedidos/" + codigo + "/items")
                        .header("Authorization", "Bearer " + meseroToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"productoId":%d,"cantidad":%d,"extraIds":[%s],"ingredientesRemovidos":[]}
                                """.formatted(productoId, cantidad, extras)))
                .andExpect(status().isCreated());
    }

    private long crearExtra(String nombre, String precio) throws Exception {
        String body = mockMvc.perform(post("/api/v1/extras")
                        .header("Authorization", "Bearer " + administradorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nombre":"%s","precio":%s}
                                """.formatted(nombre, precio)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).path("id").asLong();
    }

    /**
     * Una comanda CANCELACION generada tras anular un ítem de un pedido que ya
     * está LISTO se puede marcar en preparación/lista sin que el pedido intente
     * retroceder a preparación (lo que lanzaba 422 y deshacía el cambio).
     */
    @Test
    void comandaCancelacionEnPedidoListoSePuedeMarcarSinError() throws Exception {
        long area = crearArea("Cocina Cancel " + System.nanoTime() % 100000);
        long producto = crearProductoConArea("Plato A Anular", "10.00", area);
        long mesaId = crearMesa();
        String codigo = "CAN-LISTO-" + System.nanoTime();
        crearBorrador(mesaId, codigo);
        MvcResult item = postItemConRespuesta(codigo, producto, 2);
        long lineaId = itemId(item);
        confirmar(codigo, "key-can-" + System.nanoTime());

        // Avanza el pedido a LISTO
        long comandaOrdenId = comandaDe(codigo, "ORDEN");
        marcar(comandaOrdenId, "en-preparacion");
        marcar(comandaOrdenId, "listo");
        assertEquals("LISTO", estadoPedido(codigo));

        // Solicita y aprueba anulación -> se genera comanda CANCELACION
        solicitarAnulacion(codigo, lineaId, 1, "cambio de opinión");
        aprobarAnulacionDesdeMesa(codigo, lineaId);

        long comandaCancelId = comandaDe(codigo, "CANCELACION");

        // Marcar la comanda CANCELACION en preparación debe dar 200 OK
        marcar(comandaCancelId, "en-preparacion");
        assertEquals("EN_PREPARACION", estadoComanda(comandaCancelId));

        marcar(comandaCancelId, "listo");
        assertEquals("LISTO", estadoComanda(comandaCancelId));
        // El pedido sigue LISTO
        assertEquals("LISTO", estadoPedido(codigo));
    }

    /**
     * Un pedido con dos áreas (Cocina y Barra) se marca en preparación desde
     * dos tablets a la vez. Con el lock, la segunda transacción espera a la
     * primera y ve su cambio ya confirmado: el pedido termina EN_PREPARACION.
     * Sin el lock, cada una lee el cambio de la otra sin commitear (READ
     * COMMITTED), ninguna ve las dos áreas listas y el pedido se queda en
     * CONFIRMADO para siempre.
     */
    @Test
    void dosAreasMarcadasALaVezNoDejanElPedidoSinAvanzar() throws Exception {
        long areaCocina = crearArea("Cocina lock " + System.nanoTime() % 100000);
        long areaBarra = crearArea("Barra lock " + System.nanoTime() % 100000);
        long productoA = crearProductoConArea("Lomo lock", "10.00", areaCocina);
        long productoB = crearProductoConArea("Jugo lock", "3.00", areaBarra);
        long mesaId = crearMesa();
        String codigo = "LOCK-" + System.nanoTime();
        crearBorrador(mesaId, codigo);
        postItem(codigo, productoA, 1, null, null, null);
        postItem(codigo, productoB, 1, null, null, null);
        confirmar(codigo, "key-lock-" + System.nanoTime());

        JsonNode comandas = buscar(codigo, null);
        assertEquals(2, comandas.size(), "una comanda por área");
        long idCocina = comandas.get(0).path("id").asLong();

        CountDownLatch bloqueando = new CountDownLatch(1);
        CountDownLatch puedeSeguir = new CountDownLatch(1);

        Thread primera = new Thread(() -> transacciones.executeWithoutResult(tx -> {
            List<Comanda> areas = comandaRepository.findPorPedidoParaActualizar(codigo);
            Comanda cocina = areas.stream()
                    .filter(c -> c.getId() == idCocina)
                    .findFirst().orElseThrow();
            cocina.marcarEnPreparacion();
            comandaRepository.save(cocina);
            bloqueando.countDown();
            esperarLatch(puedeSeguir);
        }));

        long idBarra = comandas.get(1).path("id").asLong();
        Thread segunda = new Thread(() -> comandaService.marcarEnPreparacion(idBarra));

        primera.start();
        assertTrue(bloqueando.await(10, TimeUnit.SECONDS), "la primera no llegó a bloquear");
        segunda.start();
        // Con el lock la segunda queda esperando; sin él alcanza a decidir con
        // la foto vieja durante esta pausa, antes de que la primera commitee.
        Thread.sleep(500);
        puedeSeguir.countDown();
        primera.join(30_000);
        segunda.join(30_000);

        mockMvc.perform(get("/api/v1/pedidos/" + codigo)
                        .header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("EN_PREPARACION"));
    }

    private void esperarLatch(CountDownLatch latch) {
        try {
            if (!latch.await(15, TimeUnit.SECONDS)) {
                throw new IllegalStateException("La transacción no continuó a tiempo");
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }

    private long comandaDe(String codigo, String tipo) throws Exception {
        JsonNode list = buscar(codigo, null);
        for (JsonNode c : list) {
            if (tipo.equals(c.path("tipo").asText())) {
                return c.path("id").asLong();
            }
        }
        throw new AssertionError("No hay comanda " + tipo + " para el pedido " + codigo);
    }

    private String estadoComanda(long id) throws Exception {
        String res = mockMvc.perform(get("/api/v1/comandas/" + id)
                        .header("Authorization", "Bearer " + cocineroToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(res).path("estado").asText();
    }

    private MvcResult postItemConRespuesta(String codigo, long productoId, int cantidad) throws Exception {
        return mockMvc.perform(post("/api/v1/pedidos/" + codigo + "/items")
                        .header("Authorization", "Bearer " + meseroToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"productoId":%d,"cantidad":%d,"extraIds":[],"ingredientesRemovidos":[]}
                                """.formatted(productoId, cantidad)))
                .andExpect(status().isCreated())
                .andReturn();
    }

    private long itemId(MvcResult item) throws Exception {
        return objectMapper.readTree(item.getResponse().getContentAsString())
                .path("lineas").get(0).path("id").asLong();
    }

    private void solicitarAnulacion(String codigo, long lineaId, int cantidad, String motivo) throws Exception {
        mockMvc.perform(post("/api/v1/pedidos/" + codigo + "/items/" + lineaId + "/anulaciones")
                        .header("Authorization", "Bearer " + meseroToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"cantidad":%d,"motivo":"%s"}
                                """.formatted(cantidad, motivo)))
                .andExpect(status().isCreated());
    }

    private void aprobarAnulacionDesdeMesa(String codigo, long lineaId) throws Exception {
        // Aprueba el ADMIN sembrado: la cuenta ADMIN no se replica desde el panel.
        String aprobadorToken = administradorToken;
        String lista = mockMvc.perform(get("/api/v1/anulaciones?pedidoCodigo=" + codigo)
                        .header("Authorization", "Bearer " + aprobadorToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        long anulacionId = -1;
        for (JsonNode anulacion : objectMapper.readTree(lista)) {
            if (anulacion.path("lineaId").asLong() == lineaId
                    && "SOLICITADA".equals(anulacion.path("estado").asText())) {
                anulacionId = anulacion.path("id").asLong();
            }
        }
        if (anulacionId < 0) {
            throw new AssertionError("No hay anulación solicitada para la línea: " + lineaId);
        }
        mockMvc.perform(patch("/api/v1/anulaciones/" + anulacionId + "/aprobar")
                        .header("Authorization", "Bearer " + aprobadorToken))
                .andExpect(status().isOk());
    }

    private void marcar(long comandaId, String transicion) throws Exception {
        mockMvc.perform(post("/api/v1/comandas/" + comandaId + "/" + transicion)
                        .header("Authorization", "Bearer " + cocineroToken))
                .andExpect(status().isOk());
    }

    private String estadoPedido(String codigo) throws Exception {
        return mockMvc.perform(get("/api/v1/pedidos/" + codigo)
                        .header("Authorization", "Bearer " + meseroToken))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()
                .replaceAll(".*\"estado\":\"([A-Z_]+)\".*", "$1");
    }

    @Test
    void confirmarIdempotenteNoDuplicaComandas() throws Exception {
        long area = crearArea("Horno");
        long producto = crearProductoConArea("Lasagna", "10.00", area);
        long mesaId = crearMesa();
        String codigo = "CMD-" + System.nanoTime();
        crearBorrador(mesaId, codigo);
        postItem(codigo, producto, 1, null, null, null);

        confirmar(codigo, "key-comandas-3");
        confirmar(codigo, "key-comandas-3");

        assertEquals(1, buscar(codigo, null).size(), "el reintento no duplica comandas");
        assertEquals(1, buscarPendientes(codigo).size(), "ni órdenes de impresión");
    }

    @Test
    void reimprimirReenvíaYElMeseroNoMarcaEnPreparacion() throws Exception {
        long area = crearArea("Cocina Veloz");
        long producto = crearProductoConArea("Burguer", "7.00", area);
        long mesaId = crearMesa();
        String codigo = "CMD-" + System.nanoTime();
        crearBorrador(mesaId, codigo);
        postItem(codigo, producto, 1, null, null, null);
        confirmar(codigo, "key-comandas-4");

        long comandaId = buscar(codigo, null).path(0).path("id").asLong();

        // Empleado sin permiso de marcar en preparación → 403
        String empleadoSinPreparacion = tokenMeseroConPermisos(
                "sin_prep_" + System.nanoTime(), "comandas:ver");
        mockMvc.perform(post("/api/v1/comandas/" + comandaId + "/en-preparacion")
                        .header("Authorization", "Bearer " + empleadoSinPreparacion))
                .andExpect(status().isForbidden());

        // Reimpresión: se crea una nueva orden de impresión
        mockMvc.perform(post("/api/v1/comandas/" + comandaId + "/reimprimir")
                        .header("Authorization", "Bearer " + cocineroToken))
                .andExpect(status().isOk());

        assertEquals(2, buscarPendientes(codigo).size(), "1 original + 1 reimpresa");
    }

    @Test
    void productoSinAreaNoGeneraComanda() throws Exception {
        long producto = crearProductoSinArea("Agua", "1.00");
        long mesaId = crearMesa();
        String codigo = "CMD-" + System.nanoTime();
        crearBorrador(mesaId, codigo);
        postItem(codigo, producto, 1, null, null, null);
        confirmar(codigo, "key-comandas-5");

        assertEquals(0, buscar(codigo, null).size(), "un producto sin área no genera comanda");
    }

    // ---------------------------------------------------------------
    // Utilidades de contexto de datos
    // ---------------------------------------------------------------

    private JsonNode buscar(String codigo, String estado) throws Exception {
        JsonNode todas = listar(null, estado);
        var result = new java.util.ArrayList<JsonNode>();
        for (JsonNode c : todas) {
            if (codigo.equals(c.path("pedidoCodigo").asText())) {
                result.add(c);
            }
        }
        return objectMapper.readTree(objectMapper.writeValueAsString(result));
    }

    private JsonNode buscarPendientes(String codigo) throws Exception {
        JsonNode todas = impresionPendientes();
        var result = new java.util.ArrayList<JsonNode>();
        for (JsonNode c : todas) {
            if (codigo.equals(c.path("pedidoCodigo").asText())) {
                result.add(c);
            }
        }
        return objectMapper.readTree(objectMapper.writeValueAsString(result));
    }

    private JsonNode listar(Long areaId, String estado) throws Exception {
        String url = "/api/v1/comandas";
        if (areaId != null || estado != null) {
            url += "?";
            if (areaId != null) {
                url += "areaId=" + areaId;
            }
            if (estado != null) {
                url += (areaId != null ? "&" : "") + "estado=" + estado;
            }
        }
        MvcResult res = mockMvc.perform(get(url)
                        .header("Authorization", "Bearer " + cocineroToken))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString());
    }

    private JsonNode impresionPendientes() throws Exception {
        MvcResult res = mockMvc.perform(get("/api/v1/comandas/impresion/pendientes")
                        .header("Authorization", "Bearer " + cocineroToken))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString());
    }

    private JsonNode buscarPorArea(JsonNode comandas, long areaId) {
        for (JsonNode c : comandas) {
            if (c.path("areaId").asLong() == areaId) {
                return c;
            }
        }
        throw new AssertionError("No hay comanda para el área " + areaId);
    }

    private long crearArea(String nombre) throws Exception {
        String body = mockMvc.perform(post("/api/v1/areas")
                        .header("Authorization", "Bearer " + administradorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nombre":"%s-%d","descripcion":"área de prueba"}
                                """.formatted(nombre, System.nanoTime() % 100000)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).path("id").asLong();
    }

    private long crearMesa() throws Exception {
        String body = mockMvc.perform(post("/api/v1/mesas")
                        .header("Authorization", "Bearer " + administradorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"numero":%d,"capacidad":4}
                                """.formatted(MESA_BASE.addAndGet(1))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).path("id").asLong();
    }

    private long crearProductoConArea(String nombre, String precio, long areaId) throws Exception {
        return crearProductoConArea(nombre, precio, areaId, List.of());
    }

    private long crearProductoConArea(String nombre, String precio, long areaId, List<String> ingredientes) throws Exception {
        String ingredientesJson = "[\"" + String.join("\",\"", ingredientes) + "\"]";
        String body = mockMvc.perform(post("/api/v1/productos")
                        .header("Authorization", "Bearer " + administradorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nombre":"%s-%d","precio":%s,"areaId":%d,"extraIds":[],"ingredientes":%s}
                                """.formatted(nombre, System.nanoTime() % 100000, precio, areaId, ingredientesJson)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).path("id").asLong();
    }

    private long crearProductoSinArea(String nombre, String precio) throws Exception {
        String body = mockMvc.perform(post("/api/v1/productos")
                        .header("Authorization", "Bearer " + administradorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nombre":"%s-%d","precio":%s,"extraIds":[],"ingredientes":[]}
                                """.formatted(nombre, System.nanoTime() % 100000, precio)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).path("id").asLong();
    }

    private void crearBorrador(long mesaId, String codigo) throws Exception {
        mockMvc.perform(post("/api/v1/pedidos")
                        .header("Authorization", "Bearer " + meseroToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"codigo":"%s","mesaId":%d}
                                """.formatted(codigo, mesaId)))
                .andExpect(status().isCreated());
    }

    private void postItem(String codigo, long productoId, int cantidad, Long extraId,
                          String ingrediente, String observaciones) throws Exception {
        String extras = extraId == null ? "[]" : "[" + extraId + "]";
        String removidos = ingrediente == null ? "[]" : "[\"" + ingrediente + "\"]";
        mockMvc.perform(post("/api/v1/pedidos/" + codigo + "/items")
                        .header("Authorization", "Bearer " + meseroToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"productoId":%d,"cantidad":%d,"extraIds":%s,"ingredientesRemovidos":%s,"observaciones":"%s"}
                                """.formatted(productoId, cantidad, extras, removidos, observaciones == null ? "" : observaciones)))
                .andExpect(status().isCreated());
    }

    private void confirmar(String codigo, String clave) throws Exception {
        mockMvc.perform(post("/api/v1/pedidos/" + codigo + "/confirmar")
                        .header("Authorization", "Bearer " + meseroToken)
                        .header("Idempotency-Key", clave))
                .andExpect(status().isOk());
    }
}
package com.restaurante.comandas.application;

import com.restaurante.clientes.Clientes;
import com.restaurante.comandas.domain.Comanda;
import com.restaurante.comandas.domain.ComandaEstado;
import com.restaurante.comandas.domain.ReimpresionComanda;
import com.restaurante.comandas.domain.TipoComanda;
import com.restaurante.comandas.infrastructure.ComandaRepository;
import com.restaurante.comandas.infrastructure.ReimpresionComandaRepository;
import com.restaurante.comandas.web.dto.ComandaResponse;
import com.restaurante.comandas.web.dto.ImpresionResponse;
import com.restaurante.mesas.MesaResumen;
import com.restaurante.mesas.Mesas;
import com.restaurante.pedidos.PedidoResumen;
import com.restaurante.pedidos.Pedidos;
import com.restaurante.shared.domain.exception.NotFoundException;
import com.restaurante.shared.outbox.EstadoOutbox;
import com.restaurante.shared.outbox.EventoOutbox;
import com.restaurante.shared.outbox.OutboxRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Comandas por área: listado, estados de cocina (RF-11 a RF-14), reimpresión
 * y consumo de órdenes de impresión por el agente local.
 */
@Service
@Transactional
public class ComandaService {

    private static final int TAMANO_LOTE_IMPRESION = 50;

    /** Cuánto tiempo siguen visibles para la cocina las comandas ya listas (valor pendiente de validar con el negocio). */
    static final Duration VENTANA_LISTOS = Duration.ofHours(2);

    private final ComandaRepository comandaRepository;
    private final OutboxRepository outboxRepository;
    private final ReimpresionComandaRepository reimpresionRepository;
    private final Pedidos pedidos;
    private final Clientes clientes;
    private final Mesas mesas;
    private final int reintentosMax;

    public ComandaService(ComandaRepository comandaRepository, OutboxRepository outboxRepository,
                          ReimpresionComandaRepository reimpresionRepository,
                          Pedidos pedidos, Clientes clientes, Mesas mesas,
                          @Value("${app.impresion.reintentos-max:3}") int reintentosMax) {
        this.comandaRepository = comandaRepository;
        this.outboxRepository = outboxRepository;
        this.reimpresionRepository = reimpresionRepository;
        this.pedidos = pedidos;
        this.clientes = clientes;
        this.mesas = mesas;
        this.reintentosMax = reintentosMax;
    }

    @Transactional(readOnly = true)
    public List<ComandaResponse> listar(Long areaId, ComandaEstado estado) {
        return aRespuestas(comandaRepository.buscarConLineas(areaId, estado));
    }

    /** Comandas que la cocina debe ver ahora: pendientes, en preparación y las listas recientes. */
    @Transactional(readOnly = true)
    public List<ComandaResponse> listarActivas(Long areaId) {
        return aRespuestas(comandaRepository.buscarActivasConLineas(areaId, Instant.now().minus(VENTANA_LISTOS)));
    }

    @Transactional(readOnly = true)
    public ComandaResponse obtener(Long id) {
        return unaRespuesta(cargar(id));
    }

    public ComandaResponse marcarEnPreparacion(Long id) {
        Comanda comanda = cargarConAreasBloqueadas(id);
        comanda.marcarEnPreparacion();
        avanzarSiTodoElPedidoAvanza(comanda, false);
        return unaRespuesta(comanda);
    }

    public ComandaResponse marcarListo(Long id) {
        Comanda comanda = cargarConAreasBloqueadas(id);
        comanda.marcarListo();
        avanzarSiTodoElPedidoAvanza(comanda, true);
        return unaRespuesta(comanda);
    }

    public ComandaResponse reimprimir(Long id) {
        return reimprimir(id, null);
    }

    public ComandaResponse reimprimir(Long id, String motivo) {
        Comanda comanda = cargar(id);
        EventoOutbox evento = outboxRepository.save(new EventoOutbox(
                GeneradorComandas.TIPO_OUTBOX,
                String.valueOf(comanda.getNumeroComanda()),
                comanda.getPedidoCodigo(),
                comanda.getNumeroComanda(),
                comanda.getAreaId(),
                comanda.getAreaNombre(),
                GeneradorComandas.EVENTO_REIMPRESION));
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String usuario = (auth == null || auth.getName() == null) ? "sistema" : auth.getName();
        String rol = rolSolicitante(auth);
        reimpresionRepository.save(new ReimpresionComanda(
                comanda.getId(), comanda.getNumeroComanda(), comanda.getPedidoCodigo(),
                usuario, rol, motivo, evento.getId()));
        return unaRespuesta(comanda);
    }

    /** Longitud de auditoria.reimpresiones_comanda.rol_solicitante (V34). */
    private static final int ROL_SOLICITANTE_MAX = 100;

    /**
     * Rol de quien pide la reimpresión, para la auditoría: solo los {@code ROLE_*} (sin el prefijo), ordenados y
     * unidos con coma, y nunca más de {@value #ROL_SOLICITANTE_MAX} caracteres. Las autoridades de un usuario son
     * sus permisos MÁS su rol: guardarlas todas desbordaba la columna y la BD rechazaba el insert (409).
     */
    static String rolSolicitante(Authentication auth) {
        if (auth == null) {
            return null;
        }
        String roles = auth.getAuthorities().stream()
                .map(a -> a.getAuthority())
                .filter(a -> a != null && a.startsWith("ROLE_"))
                .map(a -> a.substring("ROLE_".length()))
                .sorted()
                .collect(Collectors.joining(","));
        if (roles.isEmpty()) {
            return null;
        }
        return roles.length() > ROL_SOLICITANTE_MAX ? roles.substring(0, ROL_SOLICITANTE_MAX) : roles;
    }

    @Transactional(readOnly = true)
    public Page<ReimpresionComanda> historialReimpresiones(Integer numeroComanda, String pedidoCodigo, String solicitadoPor,
                                                           String estado, Instant desde, Instant hasta, Pageable pageable) {
        return reimpresionRepository.buscar(numeroComanda, blankToNull(pedidoCodigo), blankToNull(solicitadoPor),
                blankToNull(estado), desde, hasta, pageable);
    }

    @Transactional(readOnly = true)
    public Page<ReimpresionComanda> reimpresionesDeComanda(Long comandaId, Pageable pageable) {
        cargar(comandaId);
        return reimpresionRepository.findByComandaIdOrderByCreatedAtDesc(comandaId, pageable);
    }

    @Transactional(readOnly = true)
    public List<ImpresionResponse> imprimirPendientes() {
        List<EventoOutbox> pendientes = outboxRepository.buscarPorTipoYEstados(
                GeneradorComandas.TIPO_OUTBOX,
                List.of(EstadoOutbox.PENDIENTE),
                PageRequest.of(0, TAMANO_LOTE_IMPRESION));
        Map<String, Origen> origenes = new HashMap<>();
        return pendientes.stream().map(evento -> {
            ComandaResponse comanda = evento.getNumeroComanda() == null ? null
                    : comandaRepository.findByNumeroComandaConLineas(evento.getNumeroComanda())
                            .stream().findFirst().map(c -> aRespuesta(c, origenes, Map.of())).orElse(null);
            return ImpresionResponse.from(evento, comanda);
        }).toList();
    }

    /**
     * El agente confirma que imprimió la orden; deja de entregarse (al menos
     * una vez: si no confirma, vuelve a aparecer en pendientes).
     */
    public void marcarEnviadaImpresion(Long id) {
        EventoOutbox evento = cargarOrdenDeImpresion(id);
        evento.marcarEnviado();
        reimpresionRepository.findTopByOutboxEventoId(evento.getId()).ifPresent(ReimpresionComanda::marcarEnviado);
    }

    /**
     * El agente reporta que no pudo imprimir: la orden sigue pendiente (y el agente la
     * vuelve a pedir) hasta agotar {@code app.impresion.reintentos-max}; entonces queda
     * fallida y se ve en la comanda para reimprimirla.
     */
    public void marcarErrorImpresion(Long id, String motivo) {
        EventoOutbox evento = cargarOrdenDeImpresion(id);
        evento.reportarFallo(motivo, reintentosMax);
        reimpresionRepository.findTopByOutboxEventoId(evento.getId()).ifPresent(r -> {
            if (evento.getEstado() == EstadoOutbox.FALLIDO) r.marcarFallido(motivo);
        });
    }

    /**
     * El outbox es una tabla compartida con otros módulos (las notificaciones
     * de estado de la app del cliente), así que la orden de impresión se
     * busca acotando por su tipo. Sin el filtro, un acknowledgment podía
     * marcar como enviado el evento de otro módulo y perder la notificación.
     */
    private String blankToNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }

    private EventoOutbox cargarOrdenDeImpresion(Long id) {
        return outboxRepository.findByTipoAndId(GeneradorComandas.TIPO_OUTBOX, id)
                .orElseThrow(() -> new NotFoundException("Orden de impresión " + id + " no encontrada"));
    }

    private List<ComandaResponse> aRespuestas(List<Comanda> comandas) {
        Map<String, Origen> origenes = new HashMap<>();
        Map<String, EstadoOutbox> impresiones = impresiones(comandas);
        return comandas.stream().map(c -> aRespuesta(c, origenes, impresiones)).toList();
    }

    private ComandaResponse unaRespuesta(Comanda comanda) {
        return aRespuesta(comanda, new HashMap<>(), impresiones(List.of(comanda)));
    }

    private ComandaResponse aRespuesta(Comanda comanda, Map<String, Origen> origenes,
                                       Map<String, EstadoOutbox> impresiones) {
        Origen origen = origenes.computeIfAbsent(comanda.getPedidoCodigo(), this::origenDe);
        EstadoOutbox impresion = impresiones.get(String.valueOf(comanda.getNumeroComanda()));
        return ComandaResponse.from(comanda, origen.mesaNumero(), origen.canal(), origen.entrega(),
                impresion == null ? null : impresion.name());
    }

    /**
     * Estado de la última orden de impresión de cada comanda (número como texto), en una
     * sola consulta para todo el lote.
     */
    private Map<String, EstadoOutbox> impresiones(Collection<Comanda> comandas) {
        if (comandas.isEmpty()) {
            return Map.of();
        }
        List<String> numeros = comandas.stream().map(c -> String.valueOf(c.getNumeroComanda())).distinct().toList();
        return outboxRepository.buscarPorTipoYAgregados(GeneradorComandas.TIPO_OUTBOX, numeros).stream()
                .collect(Collectors.toMap(EventoOutbox::getAgregadoId, EventoOutbox::getEstado, (a, b) -> b));
    }

    /**
     * Mesa del pedido de salón. Los pedidos de la app no tienen mesa: se indica si son para
     * retirar o a domicilio.
     */
    private Origen origenDe(String pedidoCodigo) {
        return pedidos.pedidoConfirmado(pedidoCodigo)
                .map(pedido -> new Origen(numeroDeMesa(pedido), ComandaResponse.CANAL_SALON, null))
                .orElseGet(() -> new Origen(null, ComandaResponse.CANAL_APP,
                        clientes.metodoEntregaDe(pedidoCodigo).orElse(null)));
    }

    private Integer numeroDeMesa(PedidoResumen pedido) {
        return mesas.mesa(pedido.mesaId()).map(MesaResumen::numero).orElse(null);
    }

    private record Origen(Integer mesaNumero, String canal, String entrega) {
    }

    private Comanda cargar(Long id) {
        return comandaRepository.findByIdConLineas(id)
                .orElseThrow(() -> new NotFoundException("Comanda " + id + " no encontrada"));
    }

    /**
     * Carga la comanda y bloquea para escritura todas las comandas de su pedido
     * antes de mutarla. Sin el lock, dos áreas marcadas a la vez leen la una el
     * cambio sin commitear de la otra (READ COMMITTED), ninguna ve el pedido
     * completo y el pedido no avanza nunca. El lock se toma antes de cambiar el
     * estado para que dos transacciones no se pisen al bloquear.
     */
    private Comanda cargarConAreasBloqueadas(Long id) {
        Comanda comanda = cargar(id);
        comandaRepository.findPorPedidoParaActualizar(comanda.getPedidoCodigo());
        return comanda;
    }

    /**
     * Un pedido genera una comanda por área, así que el estado del pedido no
     * puede depender de una sola: con el paso de una comanda, el pedido quedaba
     * "en preparación" o "listo" mientras otra cocina no había empezado, y el
     * mesero veía un pedido que aún no estaba. El pedido avanza cuando todas
     * sus áreas llegaron al estado, y solo se consideran las comandas de
     * orden: las de cancelación son instrucciones aparte y su propio ciclo.
     */
    private void avanzarSiTodoElPedidoAvanza(Comanda comanda, boolean listo) {
        if (comanda.getTipo() != TipoComanda.ORDEN) {
            return;
        }
        String codigo = comanda.getPedidoCodigo();
        List<Comanda> areas = comandaRepository.findPorPedido(codigo).stream()
                .filter(c -> c.getTipo() == TipoComanda.ORDEN)
                .toList();
        boolean todasListas = areas.stream().allMatch(c -> c.getEstado() == ComandaEstado.LISTO);
        boolean todasPreparando = areas.stream()
                .allMatch(c -> c.getEstado() == ComandaEstado.EN_PREPARACION
                        || c.getEstado() == ComandaEstado.LISTO);
        if (listo) {
            if (todasListas) {
                avanzar(codigo, true);
            }
        } else if (todasPreparando) {
            avanzar(codigo, false);
        }
    }

    /**
     * Avanza el pedido presencial (RF-14/RF-15); si el código pertenece a un
     * pedido de la app del cliente, avanza su estado vía el SPI de clientes
     * (RF-44). No se usa try/catch sobre el SPI de pedidos porque su
     * NotFound marcaría la transacción rollback-only.
     */
    private void avanzar(String codigo, boolean listo) {
        if (pedidos.existe(codigo)) {
            if (listo) {
                pedidos.marcarListo(codigo);
            } else {
                pedidos.marcarEnPreparacion(codigo);
            }
        } else if (listo) {
            clientes.marcarListo(codigo);
        } else {
            clientes.marcarEnPreparacion(codigo);
        }
    }
}
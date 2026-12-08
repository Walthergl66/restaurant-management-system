package com.restaurante.cobros.application;

import com.restaurante.auditoria.Auditoria;
import com.restaurante.caja.CajaResumen;
import com.restaurante.caja.Cajas;
import com.restaurante.clientes.Clientes;
import com.restaurante.clientes.EstadoCobroPedido;
import com.restaurante.clientes.PedidoCobroSPI;
import com.restaurante.cobros.CobrosPedidoApp;
import com.restaurante.cobros.domain.CobroPedidoApp;
import com.restaurante.cobros.domain.EstadoCobro;
import com.restaurante.cobros.infrastructure.CobroPedidoAppRepository;
import com.restaurante.shared.domain.Money;
import com.restaurante.shared.domain.exception.BusinessRuleException;
import com.restaurante.shared.domain.exception.ConflictException;
import com.restaurante.shared.domain.exception.NotFoundException;
import com.restaurante.shared.pagos.MetodosPagoHabilitados;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Cobro de los pedidos de la app. El cajero cobra en caja el retiro (antes de entregarlo) y verifica la transferencia
 * de un domicilio (antes de enviarlo); el efectivo de un domicilio lo cobra el repartidor contra entrega y lo rinde al
 * cajero. Cada cobro pagado deja su ingreso en la caja abierta.
 *
 * <p>El importe sale siempre del pedido (nunca de la petición), y un pedido se cobra una sola vez.
 */
@Service
@Transactional
public class CobroPedidoAppService implements EstadoCobroPedido, CobrosPedidoApp {

    private static final String CATEGORIA_AUDITORIA = "COBROS";

    private final CobroPedidoAppRepository cobros;
    private final Clientes clientes;
    private final Cajas cajas;
    private final MetodosPagoHabilitados metodosPago;
    private final Auditoria auditoria;
    private final ObjectMapper objectMapper;

    public CobroPedidoAppService(CobroPedidoAppRepository cobros, Clientes clientes, Cajas cajas,
                                 MetodosPagoHabilitados metodosPago, Auditoria auditoria, ObjectMapper objectMapper) {
        this.cobros = cobros;
        this.clientes = clientes;
        this.cajas = cajas;
        this.metodosPago = metodosPago;
        this.auditoria = auditoria;
        this.objectMapper = objectMapper;
    }

    @Override
    @Transactional(readOnly = true)
    public List<CobrosPedidoApp.CobroPagado> cobrosPagadosEnPeriodo(java.time.Instant desde, java.time.Instant hasta) {
        return cobros.findByEstadoAndPagadoAtBetweenOrderByPagadoAtAsc(EstadoCobro.PAGADO, desde, hasta).stream()
                // Un efectivo recibido en 0 (dinero perdido) no es una venta: no entró dinero a la caja.
                .filter(c -> c.getMontoRecibido().getAmount().signum() > 0)
                .map(c -> new CobrosPedidoApp.CobroPagado(c.getPedidoClienteId(), c.getMetodo(),
                        c.getMontoRecibido().getAmount(), c.getPagadoAt()))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public boolean estaPagado(Long pedidoClienteId) {
        return cobros.existsByPedidoClienteIdAndEstado(pedidoClienteId, EstadoCobro.PAGADO);
    }

    /** Pedidos que se pagan en caja (retiro, o domicilio con transferencia) y aún no tienen cobro. */
    @Transactional(readOnly = true)
    public List<PedidoCobroSPI> porCobrar() {
        List<PedidoCobroSPI> candidatos = clientes.pedidosPorCobrar();
        if (candidatos.isEmpty()) {
            return candidatos;
        }
        Set<Long> yaCobrados = cobros.findByPedidoClienteIdIn(
                        candidatos.stream().map(PedidoCobroSPI::pedidoClienteId).toList())
                .stream().map(CobroPedidoApp::getPedidoClienteId).collect(Collectors.toSet());
        return candidatos.stream().filter(p -> !yaCobrados.contains(p.pedidoClienteId())).toList();
    }

    /**
     * El cajero cobra un pedido de la app en caja. Idempotente: si ya está pagado devuelve ese cobro sin repetir
     * el ingreso. 422 si el método no está habilitado, la transferencia no trae referencia, el pedido no se puede
     * cobrar (sin confirmar, anulado) o es un domicilio en efectivo (lo cobra el repartidor), o no hay caja abierta.
     */
    public CobroRegistrado cobrar(String codigo, String metodo, String referencia) {
        String m = metodo == null ? "" : metodo.trim().toUpperCase();
        if (!metodosPago.estaHabilitado(m)) {
            throw new BusinessRuleException("El método de pago " + (m.isEmpty() ? "indicado" : m)
                    + " aún no está disponible. Métodos habilitados: " + String.join(", ", metodosPago.nombres()));
        }
        PedidoCobroSPI pedido = clientes.datosCobro(codigo)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + codigo));
        if ("BORRADOR".equals(pedido.estado()) || "ANULADO".equals(pedido.estado())) {
            throw new BusinessRuleException("Un pedido " + pedido.estado().toLowerCase() + " no se puede cobrar");
        }
        if ("DOMICILIO".equals(pedido.metodoEntrega()) && "EFECTIVO".equals(m)) {
            throw new BusinessRuleException("El efectivo de un domicilio lo cobra el repartidor contra entrega y lo rinde al cajero");
        }

        var existente = cobros.findByPedidoClienteId(pedido.pedidoClienteId());
        if (existente.isPresent()) {
            if (existente.get().getEstado() == EstadoCobro.PAGADO) {
                return CobroRegistrado.de(existente.get(), codigo);
            }
            throw new BusinessRuleException("El efectivo de este pedido está pendiente de rendición por el repartidor");
        }

        String ref = referencia == null ? null : referencia.trim();
        if ("TRANSFERENCIA".equals(m) && (ref == null || ref.isEmpty())) {
            throw new BusinessRuleException("Indica la referencia de la transferencia");
        }
        if (!"TRANSFERENCIA".equals(m)) {
            ref = null;
        }
        CajaResumen caja = cajas.cajaAbierta()
                .orElseThrow(() -> new BusinessRuleException("No hay una caja abierta; abra caja antes de cobrar"));

        String cajero = actorActual();
        CobroPedidoApp cobro;
        try {
            cobro = cobros.saveAndFlush(CobroPedidoApp.pagadoEnCaja(
                    pedido.pedidoClienteId(), m, Money.of(pedido.total()), cajero, ref, caja.id()));
        } catch (DataIntegrityViolationException e) {
            throw new ConflictException("El pedido ya fue cobrado");
        }
        boolean afectaEfectivo = "EFECTIVO".equals(m);
        cajas.registrarIngreso(caja.id(), "Pedido app " + codigo, pedido.total(), m, null, afectaEfectivo);
        clientes.marcarCobrado(pedido.pedidoClienteId());
        auditar("COBRO_PEDIDO_APP", cobro, Map.of("codigo", codigo, "metodo", m, "monto", pedido.total().toPlainString(),
                "actor", cajero));
        return CobroRegistrado.de(cobro, codigo);
    }

    // ---- reparto: cobro contra entrega y rendición ----

    @Override
    @Transactional(readOnly = true)
    public void validarEntregable(Long pedidoClienteId) {
        if (!esEntregable(pedidoClienteId)) {
            throw new BusinessRuleException(
                    "La transferencia de este pedido no está verificada en caja: no se puede entregar todavía");
        }
    }

    @Override
    @Transactional(readOnly = true)
    public boolean esEntregable(Long pedidoClienteId) {
        return clientes.datosCobroPorId(pedidoClienteId)
                .map(pedido -> !"TRANSFERENCIA".equals(pedido.metodoPago()) || estaPagado(pedidoClienteId))
                .orElse(true);
    }

    @Override
    @Transactional(readOnly = true)
    public java.util.Optional<BigDecimal> montoContraEntrega(Long pedidoClienteId) {
        return clientes.datosCobroPorId(pedidoClienteId)
                .filter(p -> "DOMICILIO".equals(p.metodoEntrega()) && "EFECTIVO".equals(p.metodoPago()))
                .filter(p -> cobros.findByPedidoClienteId(pedidoClienteId).isEmpty())
                .map(PedidoCobroSPI::total);
    }

    @Override
    public void registrarCobroContraEntrega(Long pedidoClienteId, Long repartidorId, String repartidorUsername) {
        PedidoCobroSPI pedido = clientes.datosCobroPorId(pedidoClienteId)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + pedidoClienteId));
        if (!"DOMICILIO".equals(pedido.metodoEntrega()) || !"EFECTIVO".equals(pedido.metodoPago())) {
            return;
        }
        if (cobros.findByPedidoClienteId(pedidoClienteId).isPresent()) {
            return;
        }
        CobroPedidoApp cobro;
        try {
            cobro = cobros.saveAndFlush(CobroPedidoApp.contraEntrega(
                    pedidoClienteId, Money.of(pedido.total()), repartidorId, repartidorUsername));
        } catch (DataIntegrityViolationException e) {
            // Idempotencia ante carrera: si ya existe cobro para el pedido, no duplicar ni fallar.
            if (cobros.findByPedidoClienteId(pedidoClienteId).isEmpty()) {
                throw e;
            }
            return;
        }
        // Fuera del try: un fallo al completar el pedido o guardar su venta no se confunde con la carrera.
        clientes.marcarCobrado(pedidoClienteId);
        auditar("COBRO_CONTRA_ENTREGA", cobro, Map.of("codigo", pedido.codigo(), "monto", pedido.total().toPlainString(),
                "repartidor", repartidorUsername));
    }

    @Override
    @Transactional(readOnly = true)
    public EfectivoPorRendir efectivoPorRendir(String repartidorUsername) {
        return agrupar(repartidorUsername, cobros.findByEstadoAndCobradoPorOrderByIdAsc(EstadoCobro.POR_RENDIR, repartidorUsername));
    }

    /** Efectivo por rendir de todos los repartidores, agrupado por quien lo cobró (para el cajero y el mesero). */
    @Transactional(readOnly = true)
    public List<EfectivoPorRendir> rendicionesPendientes() {
        Map<String, List<CobroPedidoApp>> porCobrador = cobros.findByEstadoOrderByIdAsc(EstadoCobro.POR_RENDIR).stream()
                .collect(Collectors.groupingBy(CobroPedidoApp::getCobradoPor, LinkedHashMap::new, Collectors.toList()));
        return porCobrador.entrySet().stream().map(e -> agrupar(e.getKey(), e.getValue())).toList();
    }

    /**
     * El cajero recibe el efectivo de un cobro contra entrega: queda PAGADO y registrado en la caja abierta. Si lo
     * recibido difiere de lo cobrado hay que indicar el motivo. 422 sin caja abierta o si ya estaba recibido.
     */
    public CobroRegistrado recibir(Long cobroId, BigDecimal montoRecibido, String motivo) {
        CobroPedidoApp cobro = cobros.findById(cobroId)
                .orElseThrow(() -> new NotFoundException("Cobro no encontrado: " + cobroId));
        CajaResumen caja = cajas.cajaAbierta()
                .orElseThrow(() -> new BusinessRuleException("No hay una caja abierta; abra caja antes de recibir efectivo"));
        BigDecimal recibido = montoRecibido != null ? montoRecibido : cobro.getMonto().getAmount();
        if (recibido.signum() < 0) {
            throw new BusinessRuleException("El monto recibido no puede ser negativo");
        }
        String cajero = actorActual();
        cobro.recibir(Money.of(recibido), motivo, cajero, caja.id());
        cobros.save(cobro);
        String codigo = clientes.datosCobroPorId(cobro.getPedidoClienteId()).map(PedidoCobroSPI::codigo).orElse("?");
        if (recibido.signum() > 0) {
            cajas.registrarIngreso(caja.id(), "Efectivo domicilio " + codigo + " (" + cobro.getCobradoPor() + ")",
                    recibido, "EFECTIVO", null, true);
        }
        Map<String, String> detalle = new LinkedHashMap<>();
        detalle.put("codigo", codigo);
        detalle.put("repartidor", cobro.getCobradoPor());
        detalle.put("cobrado", cobro.getMonto().getAmount().toPlainString());
        detalle.put("recibido", recibido.toPlainString());
        if (cobro.getMotivoDiferencia() != null) {
            detalle.put("motivoDiferencia", cobro.getMotivoDiferencia());
        }
        detalle.put("actor", cajero);
        auditar("RENDICION_RECIBIDA", cobro, detalle);
        return CobroRegistrado.de(cobro, codigo);
    }

    private EfectivoPorRendir agrupar(String cobradoPor, List<CobroPedidoApp> lista) {
        BigDecimal total = lista.stream().map(c -> c.getMonto().getAmount()).reduce(BigDecimal.ZERO, BigDecimal::add);
        List<CobroPorRendir> detalle = lista.stream().map(c -> new CobroPorRendir(
                c.getId(), c.getPedidoClienteId(),
                clientes.datosCobroPorId(c.getPedidoClienteId()).map(PedidoCobroSPI::codigo).orElse(null),
                c.getMonto().getAmount(), c.getCreatedAt())).toList();
        return new EfectivoPorRendir(cobradoPor, total, detalle);
    }

    private String actorActual() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getName() != null ? auth.getName() : "sistema";
    }

    private void auditar(String tipo, CobroPedidoApp cobro, Map<String, String> detalle) {
        auditoria.registrar(tipo, "COBRO_PEDIDO_APP", String.valueOf(cobro.getId()),
                json(new LinkedHashMap<>(detalle)), CATEGORIA_AUDITORIA);
    }

    private String json(Map<String, String> detalle) {
        try {
            return objectMapper.writeValueAsString(detalle);
        } catch (Exception e) {
            return "{\"detalle\":\"no serializable\"}";
        }
    }

    /** Cobro ya registrado, tal como se devuelve a la web. */
    public record CobroRegistrado(Long cobroId, String codigo, String metodo, BigDecimal monto, String estado,
                                  String referencia) {

        static CobroRegistrado de(CobroPedidoApp c, String codigo) {
            return new CobroRegistrado(c.getId(), codigo, c.getMetodo(), c.getMonto().getAmount(), c.getEstado().name(),
                    c.getReferencia());
        }
    }
}

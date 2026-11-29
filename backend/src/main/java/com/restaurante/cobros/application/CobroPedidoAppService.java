package com.restaurante.cobros.application;

import com.restaurante.auditoria.Auditoria;
import com.restaurante.caja.CajaResumen;
import com.restaurante.caja.Cajas;
import com.restaurante.clientes.Clientes;
import com.restaurante.clientes.EstadoCobroPedido;
import com.restaurante.clientes.PedidoCobroSPI;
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
public class CobroPedidoAppService implements EstadoCobroPedido {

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
        cajas.registrarIngreso(caja.id(), "Pedido app " + codigo, pedido.total(), m, null);
        auditar("COBRO_PEDIDO_APP", cobro, Map.of("codigo", codigo, "metodo", m, "monto", pedido.total().toPlainString(),
                "actor", cajero));
        return CobroRegistrado.de(cobro, codigo);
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

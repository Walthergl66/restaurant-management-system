package com.restaurante.ventas.application;

import com.restaurante.anulaciones.AnulacionResumen;
import com.restaurante.anulaciones.Anulaciones;
import com.restaurante.clientes.Clientes;
import com.restaurante.clientes.PedidoClienteCompletado;
import com.restaurante.clientes.PedidoCobroSPI;
import com.restaurante.pedidos.LineaResumen;
import com.restaurante.pedidos.PedidoCompletado;
import com.restaurante.pedidos.PedidoResumen;
import com.restaurante.pedidos.Pedidos;
import com.restaurante.shared.ZonaNegocio;
import com.restaurante.shared.domain.Money;
import com.restaurante.shared.domain.exception.NotFoundException;
import com.restaurante.ventas.domain.VentaCompletada;
import com.restaurante.ventas.infrastructure.VentaCompletadaRepository;
import com.restaurante.ventas.infrastructure.VentaDiaRepository;
import com.restaurante.ventas.infrastructure.VentaDiaRepository.VentaDiaFila;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * Ventas por día. Cada pedido completado (de mesa o de la app) deja una venta con su monto final y el día local del
 * negocio; los totales diarios se acumulan en la misma transacción que completa el pedido. Una venta guardada no se
 * modifica y un pedido nunca se cuenta dos veces.
 */
@Service
@Transactional
public class VentasService {

    private static final Logger log = LoggerFactory.getLogger(VentasService.class);

    private final VentaCompletadaRepository ventas;
    private final VentaDiaRepository dias;
    private final Pedidos pedidos;
    private final Anulaciones anulaciones;
    private final Clientes clientes;
    private final ZonaNegocio zonaNegocio;

    public VentasService(VentaCompletadaRepository ventas, VentaDiaRepository dias, Pedidos pedidos,
                         Anulaciones anulaciones, Clientes clientes, ZonaNegocio zonaNegocio) {
        this.ventas = ventas;
        this.dias = dias;
        this.pedidos = pedidos;
        this.anulaciones = anulaciones;
        this.clientes = clientes;
        this.zonaNegocio = zonaNegocio;
    }

    /** Pedido de mesa completado: monto = líneas confirmadas menos anulaciones aprobadas. */
    @EventListener
    public void alCompletarPedido(PedidoCompletado evento) {
        if (ventas.existsByOrigenAndReferencia(VentaCompletada.MESA, evento.pedidoCodigo())) {
            return;
        }
        PedidoResumen pedido = pedidos.pedidoConfirmado(evento.pedidoCodigo()).orElse(null);
        if (pedido == null) {
            log.warn("No se registró la venta del pedido {}: no está confirmado", evento.pedidoCodigo());
            return;
        }
        BigDecimal monto = BigDecimal.ZERO;
        for (LineaResumen linea : pedido.lineas()) {
            monto = monto.add(linea.subtotal());
        }
        for (AnulacionResumen anulacion : anulaciones.aprobadasDe(List.of(evento.pedidoCodigo()))) {
            monto = monto.subtract(anulacion.precioUnitario().multiply(BigDecimal.valueOf(anulacion.cantidad())));
        }
        registrar(VentaCompletada.MESA, evento.pedidoCodigo(), monto, evento.completadoAt());
    }

    /** Pedido de la app completado: monto = total del pedido (igual al del cobro). */
    @EventListener
    public void alCompletarPedidoApp(PedidoClienteCompletado evento) {
        if (ventas.existsByOrigenAndReferencia(VentaCompletada.APP, evento.codigo())) {
            return;
        }
        PedidoCobroSPI datos = clientes.datosCobroPorId(evento.pedidoClienteId()).orElse(null);
        if (datos == null) {
            log.warn("No se registró la venta del pedido {}: no existe", evento.codigo());
            return;
        }
        registrar(VentaCompletada.APP, evento.codigo(), datos.total(), evento.completadoAt());
    }

    private void registrar(String origen, String referencia, BigDecimal monto, Instant completadoAt) {
        BigDecimal montoFinal = Money.round(monto.max(BigDecimal.ZERO));
        LocalDate fecha = zonaNegocio.fecha(completadoAt);
        ventas.save(new VentaCompletada(origen, referencia, Money.of(montoFinal), completadoAt, fecha));
        boolean esMesa = VentaCompletada.MESA.equals(origen);
        ventas.acumularEnDia(fecha, montoFinal, esMesa ? montoFinal : BigDecimal.ZERO, esMesa ? BigDecimal.ZERO : montoFinal,
                Instant.now());
    }

    @Transactional(readOnly = true)
    public List<VentaDia> dias(LocalDate desde, LocalDate hasta) {
        return dias.entre(desde, hasta).stream().map(VentasService::aDia).toList();
    }

    @Transactional(readOnly = true)
    public DetalleDia detalle(LocalDate fecha) {
        VentaDia dia = dias.de(fecha).map(VentasService::aDia)
                .orElseThrow(() -> new NotFoundException("No hay ventas el " + fecha));
        List<VentaPedido> pedidosDelDia = ventas.findByFechaOrderByCompletadoAtAscIdAsc(fecha).stream()
                .map(v -> new VentaPedido(v.getOrigen(), v.getReferencia(), v.getMonto().getAmount(), v.getCompletadoAt()))
                .toList();
        return new DetalleDia(dia, pedidosDelDia);
    }

    private static VentaDia aDia(VentaDiaFila f) {
        return new VentaDia(f.getFecha(), f.getTotal(), f.getTotalMesa(), f.getTotalApp(), f.getNumeroPedidos());
    }

    public record VentaDia(String fecha, BigDecimal total, BigDecimal totalMesa, BigDecimal totalApp, int numeroPedidos) {
    }

    public record VentaPedido(String origen, String codigo, BigDecimal monto, Instant completadoAt) {
    }

    public record DetalleDia(VentaDia dia, List<VentaPedido> pedidos) {
    }
}

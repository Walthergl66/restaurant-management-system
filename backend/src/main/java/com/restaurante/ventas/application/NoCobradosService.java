package com.restaurante.ventas.application;

import com.restaurante.auditoria.Auditoria;
import com.restaurante.caja.Cajas;
import com.restaurante.clientes.Clientes;
import com.restaurante.cuentas.Cuentas;
import com.restaurante.pedidos.Pedidos;
import com.restaurante.shared.VentaNoCobrada;
import com.restaurante.shared.ZonaNegocio;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/**
 * Un pedido que pasa un día sin cobrarse se marca como NO COBRADO y ya no puede cobrarse. Cada uno queda en
 * auditoría con su monto y con quién tenía la caja el día del pedido. Corre cada madrugada (hora del negocio) y al
 * arrancar, por si el servidor estuvo apagado a esa hora.
 */
@Service
public class NoCobradosService {

    private static final Logger log = LoggerFactory.getLogger(NoCobradosService.class);

    private final Pedidos pedidos;
    private final Clientes clientes;
    private final Cuentas cuentas;
    private final Cajas cajas;
    private final Auditoria auditoria;
    private final ZonaNegocio zonaNegocio;

    public NoCobradosService(Pedidos pedidos, Clientes clientes, Cuentas cuentas, Cajas cajas,
                             Auditoria auditoria, ZonaNegocio zonaNegocio) {
        this.pedidos = pedidos;
        this.clientes = clientes;
        this.cuentas = cuentas;
        this.cajas = cajas;
        this.auditoria = auditoria;
        this.zonaNegocio = zonaNegocio;
    }

    @Scheduled(cron = "0 5 0 * * *", zone = "${app.zona-horaria:America/Guayaquil}")
    public void programado() {
        ejecutar();
    }

    @EventListener(ApplicationReadyEvent.class)
    public void alArrancar() {
        try {
            ejecutar();
        } catch (RuntimeException e) {
            log.warn("No se pudo revisar los pedidos no cobrados al arrancar", e);
        }
    }

    /** Marca lo anterior a hoy (hora del negocio). Devuelve lo marcado. */
    public List<VentaNoCobrada> ejecutar() {
        return marcarAntesDe(zonaNegocio.fecha(Instant.now()).atStartOfDay(zonaNegocio.zona()).toInstant());
    }

    @Transactional
    public List<VentaNoCobrada> marcarAntesDe(Instant limite) {
        List<VentaNoCobrada> marcados = new ArrayList<>(pedidos.marcarNoCobrados(limite));
        marcados.addAll(clientes.marcarNoCobrados(limite));
        marcados.stream().map(VentaNoCobrada::cuentaId).filter(java.util.Objects::nonNull).distinct()
                .forEach(cuentas::cerrarSinCobro);
        for (VentaNoCobrada v : marcados) {
            auditar(v);
        }
        return marcados;
    }

    private void auditar(VentaNoCobrada v) {
        LocalDate dia = zonaNegocio.fecha(v.creadoAt());
        Instant desde = dia.atStartOfDay(zonaNegocio.zona()).toInstant();
        Instant hasta = dia.plusDays(1).atStartOfDay(zonaNegocio.zona()).toInstant();
        List<String> cajeros = cajas.cajerosEntre(desde, hasta);
        String quien = cajeros.isEmpty() ? "sin caja abierta ese día" : String.join(", ", cajeros);
        String detalle = "{\"origen\":\"%s\",\"monto\":\"%s\",\"fechaPedido\":\"%s\",\"cajaDelDia\":\"%s\"}"
                .formatted(v.origen(), v.total().toPlainString(), dia, quien.replace("\"", "'"));
        try {
            auditoria.registrar("SISTEMA", "VENTA_NO_COBRADA", "PEDIDO", v.codigo(), detalle, "VENTAS");
        } catch (RuntimeException e) {
            log.warn("No se pudo auditar el pedido no cobrado {}", v.codigo(), e);
        }
    }
}

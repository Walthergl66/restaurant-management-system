package com.restaurante.ventas.web;

import com.restaurante.usuarios.PermisoCodigo;
import com.restaurante.ventas.application.VentasService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * Ventas por día de pedidos completados (entregados y cobrados), en el día local del negocio.
 */
@RestController
@RequestMapping("/api/v1/ventas")
@Tag(name = "ventas", description = "Ventas diarias de pedidos completados")
public class VentasController {

    private final VentasService ventasService;

    public VentasController(VentasService ventasService) {
        this.ventasService = ventasService;
    }

    @GetMapping("/dias")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.REPORTES_VER + "')")
    @Operation(summary = "Ventas por día del rango (más reciente primero; los días sin ventas se omiten)")
    public List<VentaDiaResponse> dias(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta) {
        return ventasService.dias(desde, hasta).stream().map(VentaDiaResponse::de).toList();
    }

    @GetMapping("/dias/{fecha}")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.REPORTES_VER + "')")
    @Operation(summary = "Detalle de un día: totales y pedidos completados (404 si no hubo ventas)")
    public VentaDiaDetalleResponse detalle(@PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fecha) {
        VentasService.DetalleDia d = ventasService.detalle(fecha);
        return new VentaDiaDetalleResponse(VentaDiaResponse.de(d.dia()),
                d.pedidos().stream().map(VentaPedidoResponse::de).toList());
    }

    public record VentaDiaResponse(String fecha, BigDecimal total, BigDecimal totalMesa, BigDecimal totalApp,
                                   int numeroPedidos) {
        static VentaDiaResponse de(VentasService.VentaDia d) {
            return new VentaDiaResponse(d.fecha(), d.total(), d.totalMesa(), d.totalApp(), d.numeroPedidos());
        }
    }

    public record VentaPedidoResponse(String origen, String codigo, BigDecimal monto, Instant completadoAt) {
        static VentaPedidoResponse de(VentasService.VentaPedido p) {
            return new VentaPedidoResponse(p.origen(), p.codigo(), p.monto(), p.completadoAt());
        }
    }

    public record VentaDiaDetalleResponse(VentaDiaResponse dia, List<VentaPedidoResponse> pedidos) {
    }
}

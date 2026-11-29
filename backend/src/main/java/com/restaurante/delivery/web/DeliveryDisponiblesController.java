package com.restaurante.delivery.web;

import com.restaurante.delivery.application.AsignacionResumen;
import com.restaurante.delivery.application.AsignacionService;
import com.restaurante.delivery.application.PedidoDisponible;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.List;

/**
 * Pedidos que el REPARTIDOR puede tomar por su cuenta: los domicilios que cocina o el mesero enviaron para
 * entrega. Tomar crea la asignación a su nombre (misma regla de unicidad que la asignación del administrador);
 * soltar la libera mientras no haya salido a ruta. Solo un repartidor HABILITADO opera.
 */
@RestController
@RequestMapping("/api/v1/delivery")
@Tag(name = "delivery-disponibles", description = "Pedidos disponibles para tomar, tomar y soltar")
public class DeliveryDisponiblesController {

    private final AsignacionService asignaciones;

    public DeliveryDisponiblesController(AsignacionService asignaciones) {
        this.asignaciones = asignaciones;
    }

    @GetMapping("/pedidos-disponibles")
    @PreAuthorize("hasAuthority('delivery:mis-entregas')")
    @Operation(summary = "Domicilios enviados para entrega y sin repartidor (sin teléfono ni apellidos)")
    public List<PedidoDisponibleResponse> disponibles() {
        return asignaciones.disponiblesParaTomar().stream().map(PedidoDisponibleResponse::de).toList();
    }

    @PostMapping("/pedidos/{pedidoClienteId}/tomar")
    @PreAuthorize("hasAuthority('delivery:recorrido-operar')")
    @Operation(summary = "El repartidor toma un pedido enviado (409 si otro lo tomó antes)")
    public TomadoResponse tomar(@PathVariable Long pedidoClienteId) {
        return TomadoResponse.de(asignaciones.tomar(pedidoClienteId));
    }

    @PostMapping("/pedidos/{pedidoClienteId}/soltar")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('delivery:recorrido-operar')")
    @Operation(summary = "El repartidor suelta un pedido que tomó y aún no sacó a ruta")
    public void soltar(@PathVariable Long pedidoClienteId) {
        asignaciones.soltar(pedidoClienteId);
    }

    /** Pedido disponible; no expone teléfono, apellidos, referencia ni PIN. */
    public record PedidoDisponibleResponse(
            Long pedidoClienteId,
            String codigo,
            String clienteNombre,
            String direccion,
            BigDecimal lat,
            BigDecimal lng) {

        static PedidoDisponibleResponse de(PedidoDisponible p) {
            return new PedidoDisponibleResponse(
                    p.pedidoClienteId(), p.codigo(), p.clienteNombre(), p.direccion(), p.lat(), p.lng());
        }
    }

    /** Resultado de tomar un pedido. */
    public record TomadoResponse(Long asignacionId, Long pedidoClienteId, String estado) {

        static TomadoResponse de(AsignacionResumen a) {
            return new TomadoResponse(a.asignacionId(), a.pedidoClienteId(), a.estado());
        }
    }
}

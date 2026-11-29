package com.restaurante.cobros.web;

import com.restaurante.cobros.CobrosPedidoApp;
import com.restaurante.cobros.application.CobroPedidoAppService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Size;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.List;

/**
 * Rendición del efectivo que los repartidores cobran contra entrega: el cajero, el administrador y el mesero ven lo que
 * cada repartidor debe (el mesero solo lee) y el cajero lo marca pagado cuando recibe el dinero.
 */
@RestController
@RequestMapping("/api/v1/cobros/rendiciones")
@Tag(name = "cobros-rendiciones", description = "Efectivo por rendir de los repartidores")
public class RendicionesController {

    private final CobroPedidoAppService cobros;

    public RendicionesController(CobroPedidoAppService cobros) {
        this.cobros = cobros;
    }

    @GetMapping("/pendientes")
    @PreAuthorize("hasAuthority('pagos:rendiciones-ver')")
    @Operation(summary = "Efectivo por rendir de los repartidores, agrupado por repartidor y con su total")
    public List<CobrosPedidoApp.EfectivoPorRendir> pendientes() {
        return cobros.rendicionesPendientes();
    }

    @PostMapping("/{cobroId}/recibir")
    @PreAuthorize("hasAuthority('pagos:rendiciones')")
    @Operation(summary = "El cajero recibe el efectivo del repartidor: queda pagado y como ingreso de la caja abierta")
    public CobroPedidoAppService.CobroRegistrado recibir(@PathVariable Long cobroId,
                                                         @Valid @RequestBody(required = false) RecibirRequest request) {
        BigDecimal monto = request != null ? request.montoRecibido() : null;
        String motivo = request != null ? request.motivo() : null;
        return cobros.recibir(cobroId, monto, motivo);
    }

    /** Monto realmente recibido (por defecto, lo cobrado) y, si difiere, el motivo. */
    public record RecibirRequest(
            @DecimalMin(value = "0", message = "El monto recibido no puede ser negativo") BigDecimal montoRecibido,
            @Size(max = 200) String motivo) {
    }
}

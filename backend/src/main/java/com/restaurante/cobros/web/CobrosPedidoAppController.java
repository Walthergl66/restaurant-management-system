package com.restaurante.cobros.web;

import com.restaurante.clientes.PedidoCobroSPI;
import com.restaurante.cobros.application.CobroPedidoAppService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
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
 * Cobro de los pedidos de la app en caja (permiso {@code pagos:cobrar}, el mismo del cobro de cuentas): el cajero ve
 * lo que falta por cobrar y lo cobra en efectivo o con transferencia.
 */
@RestController
@RequestMapping("/api/v1/cobros/pedidos-app")
@Tag(name = "cobros", description = "Cobro de los pedidos de la app en caja")
public class CobrosPedidoAppController {

    private final CobroPedidoAppService cobros;

    public CobrosPedidoAppController(CobroPedidoAppService cobros) {
        this.cobros = cobros;
    }

    @GetMapping("/por-cobrar")
    @PreAuthorize("hasAuthority('pagos:cobrar')")
    @Operation(summary = "Pedidos de la app que se pagan en caja: retiros y domicilios con transferencia sin verificar")
    public List<PorCobrarResponse> porCobrar() {
        return cobros.porCobrar().stream().map(PorCobrarResponse::de).toList();
    }

    @PostMapping("/{codigo}/cobrar")
    @PreAuthorize("hasAuthority('pagos:cobrar')")
    @Operation(summary = "Cobra el pedido en caja (idempotente): el importe sale del pedido")
    public CobroPedidoAppService.CobroRegistrado cobrar(@PathVariable String codigo,
                                                        @Valid @RequestBody CobrarRequest request) {
        return cobros.cobrar(codigo, request.metodo(), request.referencia());
    }

    /** Método de pago (EFECTIVO o TRANSFERENCIA) y, para una transferencia, su referencia. */
    public record CobrarRequest(@NotBlank String metodo, @Size(max = 80) String referencia) {
    }

    /** Pedido por cobrar; sin datos de entrega ni de pago del cliente más allá de cómo eligió pagar. */
    public record PorCobrarResponse(Long pedidoClienteId, String codigo, String estado, String metodoEntrega,
                                    String metodoPago, BigDecimal total, String clienteNombre,
                                    java.time.Instant creadoAt, java.time.Instant noCobradoAt) {

        static PorCobrarResponse de(PedidoCobroSPI p) {
            return new PorCobrarResponse(p.pedidoClienteId(), p.codigo(), p.estado(), p.metodoEntrega(), p.metodoPago(),
                    p.total(), p.clienteNombre(), p.creadoAt(), p.noCobradoAt());
        }
    }
}

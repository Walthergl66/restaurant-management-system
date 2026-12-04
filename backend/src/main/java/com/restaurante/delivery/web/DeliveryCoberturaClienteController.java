package com.restaurante.delivery.web;

import com.restaurante.clientes.CoberturaDomicilio;
import com.restaurante.delivery.application.CoberturaDomicilioService;
import com.restaurante.delivery.application.RutaPreviaEntregaService;
import com.restaurante.shared.pagos.MetodosPagoHabilitados;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;

/**
 * Zona de entrega para la app del CLIENTE. Las endpoints viven en el módulo de delivery (dueño del radio y del
 * origen) bajo {@code /api/v1/clientes}, igual que la búsqueda de direcciones, para que {@code clientes} no
 * dependa de {@code delivery}. La app no calcula nada: pregunta y dibuja lo que responde el backend.
 */
@RestController
@RequestMapping("/api/v1/clientes/entrega")
@Tag(name = "delivery-cobertura-cliente", description = "Condiciones y zona de entrega a domicilio")
public class DeliveryCoberturaClienteController {

    private final CoberturaDomicilioService cobertura;
    private final MetodosPagoHabilitados metodosPago;
    private final RutaPreviaEntregaService rutas;

    public DeliveryCoberturaClienteController(CoberturaDomicilioService cobertura,
                                              MetodosPagoHabilitados metodosPago,
                                              RutaPreviaEntregaService rutas) {
        this.cobertura = cobertura;
        this.metodosPago = metodosPago;
        this.rutas = rutas;
    }

    /** Recargo de domicilio y, si el administrador definió una zona, su radio y el punto desde el que se mide. */
    @GetMapping("/condiciones")
    @PreAuthorize("hasAuthority('clientes:carrito-gestionar')")
    @Operation(summary = "Recargo de domicilio y zona de entrega (radio y origen) para el checkout")
    public CondicionesResponse condiciones() {
        CoberturaDomicilioService.CondicionesEntrega c = cobertura.condiciones();
        return new CondicionesResponse(c.recargoDomicilio(), c.radioKm(), c.origenLat(), c.origenLng(),
                metodosPago.nombres());
    }

    /** ¿Se entrega en este punto? Lo usa la app cada vez que el cliente mueve el marcador del mapa. */
    @GetMapping("/cobertura")
    @PreAuthorize("hasAuthority('clientes:carrito-gestionar')")
    @Operation(summary = "Indica si un punto del mapa está dentro de la zona de entrega y a qué distancia")
    public CoberturaResponse evaluar(@RequestParam BigDecimal lat, @RequestParam BigDecimal lng) {
        CoberturaDomicilio.EvaluacionCobertura e = cobertura.evaluar(lat, lng);
        return new CoberturaResponse(e.dentro(), e.distanciaKm(), e.radioKm());
    }

    /** Vista previa de ruta por carretera para la ubicación actual del checkout. */
    @PostMapping("/ruta")
    @ResponseStatus(HttpStatus.OK)
    @PreAuthorize("hasAuthority('clientes:carrito-gestionar')")
    @Operation(summary = "Calcula la ruta estimada del restaurante a una ubicación de entrega")
    public RutaPreviaEntregaService.RutaPreviaEntrega ruta(@Valid @RequestBody RutaEntregaRequest request) {
        return rutas.calcular(request.lat(), request.lng());
    }

    /** Condiciones de entrega; radio y origen nulos significan "sin límite". También informa los métodos de pago habilitados. */
    public record CondicionesResponse(BigDecimal recargoDomicilio, BigDecimal radioKm,
                                      BigDecimal origenLat, BigDecimal origenLng,
                                      java.util.List<String> metodosPagoHabilitados) {
    }

    /** Resultado de evaluar un punto; distancia y radio nulos cuando no hay límite. */
    public record CoberturaResponse(boolean dentro, BigDecimal distanciaKm, BigDecimal radioKm) {
    }

    /** Coordenadas de destino elegidas por el cliente en el checkout. */
    public record RutaEntregaRequest(
            @NotNull @DecimalMin("-90") @DecimalMax("90") BigDecimal lat,
            @NotNull @DecimalMin("-180") @DecimalMax("180") BigDecimal lng) {
    }
}

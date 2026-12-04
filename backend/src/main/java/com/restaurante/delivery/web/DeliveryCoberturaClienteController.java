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
 * Cobertura de entrega para la app del cliente. La decisión definitiva vive en el backend.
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

    @GetMapping("/condiciones")
    @PreAuthorize("hasAuthority('clientes:carrito-gestionar')")
    @Operation(summary = "Recargo y configuración de cobertura de entrega para el checkout")
    public CondicionesResponse condiciones() {
        CoberturaDomicilioService.CondicionesEntrega c = cobertura.condiciones();
        return new CondicionesResponse(c.recargoDomicilio(), c.tipoCobertura(), c.entregasHabilitadas(),
                c.radioKm(), c.origenLat(), c.origenLng(), c.zonasGeojson(), metodosPago.nombres());
    }

    @GetMapping("/cobertura")
    @PreAuthorize("hasAuthority('clientes:carrito-gestionar')")
    @Operation(summary = "Indica si un punto está dentro de la zona de entrega")
    public CoberturaResponse evaluar(@RequestParam BigDecimal lat, @RequestParam BigDecimal lng) {
        return aRespuesta(cobertura.evaluar(lat, lng));
    }

    @PostMapping("/cobertura")
    @PreAuthorize("hasAuthority('clientes:carrito-gestionar')")
    @Operation(summary = "Comprueba si una dirección tiene cobertura a domicilio")
    public CoberturaResponse evaluarPost(@Valid @RequestBody CoberturaRequest request) {
        BigDecimal lat = request.lat() != null ? request.lat() : request.latitude();
        BigDecimal lng = request.lng() != null ? request.lng() : request.longitude();
        return aRespuesta(cobertura.evaluar(lat, lng));
    }

    @PostMapping("/ruta")
    @ResponseStatus(HttpStatus.OK)
    @PreAuthorize("hasAuthority('clientes:carrito-gestionar')")
    @Operation(summary = "Calcula la ruta estimada del restaurante a una ubicación de entrega")
    public RutaPreviaEntregaService.RutaPreviaEntrega ruta(@Valid @RequestBody RutaEntregaRequest request) {
        return rutas.calcular(request.lat(), request.lng());
    }

    private CoberturaResponse aRespuesta(CoberturaDomicilio.EvaluacionCobertura e) {
        return new CoberturaResponse(e.available(), e.reason(), e.message(), e.available(), e.distanciaKm(), e.radioKm());
    }

    public record CondicionesResponse(BigDecimal recargoDomicilio, String tipoCobertura, boolean entregasHabilitadas,
                                      BigDecimal radioKm, BigDecimal origenLat, BigDecimal origenLng,
                                      Object zonasGeojson, java.util.List<String> metodosPagoHabilitados) {
    }

    /** Respuesta de cobertura. `dentro` se mantiene por compatibilidad con clientes existentes. */
    public record CoberturaResponse(boolean available, String reason, String message,
                                    boolean dentro, BigDecimal distanciaKm, BigDecimal radioKm) {
    }

    /** Acepta lat/lng o latitude/longitude. */
    public record CoberturaRequest(
            @DecimalMin("-90") @DecimalMax("90") BigDecimal lat,
            @DecimalMin("-180") @DecimalMax("180") BigDecimal lng,
            @DecimalMin("-90") @DecimalMax("90") BigDecimal latitude,
            @DecimalMin("-180") @DecimalMax("180") BigDecimal longitude) {
    }

    public record RutaEntregaRequest(
            @NotNull @DecimalMin("-90") @DecimalMax("90") BigDecimal lat,
            @NotNull @DecimalMin("-180") @DecimalMax("180") BigDecimal lng) {
    }
}

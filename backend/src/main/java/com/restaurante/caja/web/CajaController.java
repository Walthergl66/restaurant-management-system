package com.restaurante.caja.web;

import com.restaurante.caja.application.CajaService;
import com.restaurante.caja.web.dto.AperturaRequest;
import com.restaurante.caja.web.dto.ArqueoRequest;
import com.restaurante.caja.web.dto.ArqueoResponse;
import com.restaurante.caja.web.dto.CajaResponse;
import com.restaurante.caja.web.dto.CierreRequest;
import com.restaurante.caja.web.dto.EgresoRequest;
import com.restaurante.caja.web.dto.FondoSugeridoResponse;
import com.restaurante.caja.web.dto.IngresoManualRequest;
import com.restaurante.caja.web.dto.MovimientoResponse;
import com.restaurante.caja.web.dto.PreCierreResponse;
import com.restaurante.shared.domain.Money;
import com.restaurante.usuarios.PermisoCodigo;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;

import java.util.List;

/**
 * Caja: apertura de turno, movimientos (ingresos por cobros y egresos) y cierre
 * conciliado con diferencias (RF-32 a RF-35).
 */
@RestController
@RequestMapping("/api/v1/cajas")
@Tag(name = "caja", description = "Caja y turnos")
public class CajaController {

    private final CajaService cajaService;

    public CajaController(CajaService cajaService) {
        this.cajaService = cajaService;
    }

    @GetMapping
    @PreAuthorize("hasAnyAuthority('" + PermisoCodigo.CAJA_CIERRE + "', '" + PermisoCodigo.FINANZAS_VER + "')")
    @Operation(summary = "Lista cajas (turnos)")
    public List<CajaResponse> listar() {
        return cajaService.listar();
    }

    @GetMapping("/historial")
    @PreAuthorize("hasAnyAuthority('" + PermisoCodigo.CAJA_CIERRE + "', '" + PermisoCodigo.FINANZAS_VER + "')")
    @Operation(summary = "Historial paginado de cajas (turnos)")
    public Page<CajaResponse> historial(@PageableDefault(size = 20) Pageable pageable) {
        return cajaService.historial(pageable);
    }

    @GetMapping("/movimientos")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.CAJA_MOVIMIENTOS + "')")
    @Operation(summary = "Historial global paginado de movimientos de caja")
    public Page<MovimientoResponse> movimientosGlobal(
            @RequestParam(required = false) Long cajaId,
            @RequestParam(required = false) String tipo,
            @RequestParam(required = false) String metodo,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant desde,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant hasta,
            @PageableDefault(size = 20) Pageable pageable) {
        return cajaService.buscarMovimientos(cajaId, tipo, metodo, desde, hasta, pageable);
    }

    @GetMapping("/abierta")
    @PreAuthorize("hasAnyAuthority('" + PermisoCodigo.CAJA_CIERRE + "', '" + PermisoCodigo.CAJA_MOVIMIENTOS + "')")
    @Operation(summary = "Caja abierta actual (404 si no hay turno abierto)")
    public CajaResponse abierta() {
        return cajaService.cajaAbierta()
                .map(CajaResponse::from)
                .orElseThrow(() -> new com.restaurante.shared.domain.exception.NotFoundException("No hay caja abierta"));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyAuthority('" + PermisoCodigo.CAJA_CIERRE + "', '" + PermisoCodigo.FINANZAS_VER + "')")
    @Operation(summary = "Detalle de una caja")
    public CajaResponse detalle(@PathVariable Long id) {
        return cajaService.detalle(id);
    }

    @GetMapping("/{id}/movimientos")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.CAJA_MOVIMIENTOS + "')")
    @Operation(summary = "Movimientos de una caja")
    public List<MovimientoResponse> movimientos(@PathVariable Long id) {
        return cajaService.movimientos(id);
    }

    @GetMapping("/fondo-sugerido")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.CAJA_APERTURA + "')")
    @Operation(summary = "Obtiene el fondo sugerido para la pr?xima apertura de caja")
    public FondoSugeridoResponse fondoSugerido() {
        return cajaService.fondoSugerido();
    }

    @PostMapping("/apertura")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.CAJA_APERTURA + "')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Abre una caja (solo una a la vez)")
    public CajaResponse apertura(@Valid @RequestBody AperturaRequest request) {
        return cajaService.apertura(Money.of(request.montoInicial()), request.ajusteMotivo());
    }

    @PostMapping("/{id}/egresos")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.CAJA_MOVIMIENTOS + "')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Registra un egreso manual en la caja abierta")
    public MovimientoResponse egreso(@PathVariable Long id, @Valid @RequestBody EgresoRequest request) {
        return cajaService.egreso(id, request.concepto(), Money.of(request.monto()), request.metodo());
    }

    @PostMapping("/{id}/ingresos")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.CAJA_MOVIMIENTOS + "')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Registra un ingreso manual de efectivo en la caja abierta")
    public MovimientoResponse ingresoManual(@PathVariable Long id, @Valid @RequestBody IngresoManualRequest request) {
        return cajaService.ingresoManual(id, request.concepto(), Money.of(request.monto()), request.metodo());
    }

    @PostMapping("/{id}/arqueos")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.CAJA_CIERRE + "')")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Registra un arqueo de caja (conteo manual o por denominaciones)")
    public ArqueoResponse registrarArqueo(@PathVariable Long id, @Valid @RequestBody ArqueoRequest request) {
        return cajaService.registrarArqueo(id, request);
    }

    @GetMapping("/{id}/arqueos")
    @PreAuthorize("hasAnyAuthority('" + PermisoCodigo.CAJA_CIERRE + "', '" + PermisoCodigo.FINANZAS_VER + "')")
    @Operation(summary = "Lista arqueos registrados para una caja")
    public List<ArqueoResponse> arqueos(@PathVariable Long id) {
        return cajaService.arqueos(id);
    }

    @GetMapping("/{id}/pre-cierre")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.CAJA_CIERRE + "')")
    @Operation(summary = "Prevalidaci?n de cierre de caja con advertencias")
    public PreCierreResponse preCierre(@PathVariable Long id) {
        return cajaService.preCierre(id);
    }

    @PostMapping("/{id}/cierre")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.CAJA_CIERRE + "')")
    @Operation(summary = "Cierra la caja conciliando el monto real")
    public CajaResponse cierre(@PathVariable Long id, @Valid @RequestBody CierreRequest request) {
        Money retiro = request.retiroRecaudacion() == null ? null : Money.of(request.retiroRecaudacion());
        Money fondo = request.fondoRestante() == null ? null : Money.of(request.fondoRestante());
        return cajaService.cierre(id, Money.of(request.montoReal()), retiro, fondo);
    }
}
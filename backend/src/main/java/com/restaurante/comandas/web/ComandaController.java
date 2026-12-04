package com.restaurante.comandas.web;

import com.restaurante.comandas.application.ComandaService;
import com.restaurante.comandas.domain.ComandaEstado;
import com.restaurante.comandas.web.dto.ComandaResponse;
import com.restaurante.comandas.web.dto.ErrorImpresionRequest;
import com.restaurante.comandas.web.dto.ImpresionResponse;
import com.restaurante.comandas.web.dto.ReimpresionRequest;
import com.restaurante.comandas.web.dto.ReimpresionResponse;
import com.restaurante.usuarios.PermisoCodigo;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;

/**
 * Comandas por área y órdenes de impresión (RF-11 a RF-14).
 */
@RestController
@RequestMapping("/api/v1/comandas")
@Tag(name = "comandas", description = "Comandas de cocina por área")
public class ComandaController {

    private final ComandaService comandaService;

    public ComandaController(ComandaService comandaService) {
        this.comandaService = comandaService;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('" + PermisoCodigo.COMANDAS_VER + "')")
    @Operation(summary = "Lista comandas, opcionalmente por área y estado; con activas=true solo las que la cocina debe ver")
    public List<ComandaResponse> listar(@RequestParam(required = false) Long areaId,
                                        @RequestParam(required = false) ComandaEstado estado,
                                        @RequestParam(defaultValue = "false") boolean activas) {
        return activas ? comandaService.listarActivas(areaId) : comandaService.listar(areaId, estado);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.COMANDAS_VER + "')")
    @Operation(summary = "Detalle de una comanda")
    public ComandaResponse obtener(@PathVariable Long id) {
        return comandaService.obtener(id);
    }

    @PostMapping("/{id}/en-preparacion")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.PEDIDOS_ESTADO_PREPARACION + "')")
    @Operation(summary = "Marca la comanda en preparación y avanza el pedido")
    public ComandaResponse enPreparacion(@PathVariable Long id) {
        return comandaService.marcarEnPreparacion(id);
    }

    @PostMapping("/{id}/listo")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.PEDIDOS_ESTADO_LISTO + "')")
    @Operation(summary = "Marca la comanda lista y avanza el pedido")
    public ComandaResponse listo(@PathVariable Long id) {
        return comandaService.marcarListo(id);
    }

        @PostMapping("/{id}/reimprimir")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.COMANDAS_REENVIAR + "')")
    @Operation(summary = "Reenv?a una orden de impresi?n para una comanda")
    public ComandaResponse reimprimir(@PathVariable Long id, @RequestBody(required = false) @Valid ReimpresionRequest request) {
        String motivo = request == null ? null : request.motivo();
        return comandaService.reimprimir(id, motivo);
    }

    @GetMapping("/reimpresiones")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.COMANDAS_VER + "')")
    @Operation(summary = "Historial paginado de reimpresiones de comandas")
    public Page<ReimpresionResponse> reimpresiones(
            @RequestParam(required = false) Integer numeroComanda,
            @RequestParam(required = false) String pedidoCodigo,
            @RequestParam(required = false) String solicitadoPor,
            @RequestParam(required = false) String estado,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant desde,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant hasta,
            @PageableDefault(size = 20) Pageable pageable) {
        return comandaService.historialReimpresiones(numeroComanda, pedidoCodigo, solicitadoPor, estado, desde, hasta, pageable)
                .map(ReimpresionResponse::from);
    }

    @GetMapping("/{id}/reimpresiones")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.COMANDAS_VER + "')")
    @Operation(summary = "Historial de reimpresiones de una comanda")
    public Page<ReimpresionResponse> reimpresionesDeComanda(@PathVariable Long id, @PageableDefault(size = 20) Pageable pageable) {
        return comandaService.reimpresionesDeComanda(id, pageable).map(ReimpresionResponse::from);
    }

    @GetMapping("/impresion/pendientes")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.COMANDAS_VER + "')")
    @Operation(summary = "Órdenes de impresión pendientes para el agente local")
    public List<ImpresionResponse> impresionPendientes() {
        return comandaService.imprimirPendientes();
    }

    @PostMapping("/impresion/{id}/enviado")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.COMANDAS_VER + "')")
    @Operation(summary = "El agente confirma que imprimió la orden")
    public void enviadaImpresion(@PathVariable Long id) {
        comandaService.marcarEnviadaImpresion(id);
    }

    @PostMapping("/impresion/{id}/error")
    @PreAuthorize("hasAuthority('" + PermisoCodigo.COMANDAS_VER + "')")
    @Operation(summary = "El agente reporta que no pudo imprimir una orden")
    public void errorImpresion(@PathVariable Long id, @Valid @RequestBody ErrorImpresionRequest request) {
        comandaService.marcarErrorImpresion(id, request.motivo());
    }
}
package com.restaurante.clientes.web;

import com.restaurante.clientes.PedidoClienteSPI;
import com.restaurante.clientes.application.ClientesService;
import com.restaurante.usuarios.PermisoCodigo;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/clientes/operacion/monitor-pedidos")
@PreAuthorize("hasAnyRole('ADMIN', 'CAJERO') and hasAuthority('" + PermisoCodigo.PEDIDOS_VER + "')")
public class PedidosMonitorController {

    private final ClientesService clientes;

    public PedidosMonitorController(ClientesService clientes) {
        this.clientes = clientes;
    }

    @GetMapping
    public List<PedidoClienteSPI> listar() {
        return clientes.listarPedidosMonitor();
    }

    @GetMapping("/{codigo}")
    public PedidoClienteSPI obtener(@PathVariable String codigo) {
        return clientes.obtenerPedidoMonitor(codigo);
    }
}

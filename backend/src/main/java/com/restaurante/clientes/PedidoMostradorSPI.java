package com.restaurante.clientes;

import java.util.List;

/**
 * Vista de un pedido de la app para el mostrador (mesero o cocina): qué es, de quién y qué lleva.
 * No incluye datos de entrega ni del pago, salvo si ya está pagado (el retiro solo se entrega pagado).
 *
 * @param entrega "RETIRAR" o "DOMICILIO"
 * @param pagado ¿ya está pagado? (cobrado en caja, o efectivo contra entrega ya rendido)
 */
public record PedidoMostradorSPI(
        String codigo,
        String estado,
        String entrega,
        String clienteNombre,
        boolean pagado,
        List<LineaMostrador> lineas) {

    public record LineaMostrador(String nombreProducto, int cantidad) {
    }
}

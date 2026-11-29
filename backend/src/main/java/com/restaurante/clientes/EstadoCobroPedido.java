package com.restaurante.clientes;

/**
 * Estado de pago de un pedido de la app. La interfaz vive aquí (en el módulo que la consume) y la implementa el
 * módulo {@code cobros}, que es dueño de los cobros: así {@code clientes} no depende de {@code cobros}.
 */
public interface EstadoCobroPedido {

    /** ¿El pedido ya está pagado? (cobrado en caja, o efectivo contra entrega ya rendido al cajero). */
    boolean estaPagado(Long pedidoClienteId);
}

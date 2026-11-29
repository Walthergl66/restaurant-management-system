package com.restaurante.clientes;

/**
 * PIN de entrega de un pedido a domicilio. Solo se entrega a su dueño: nunca viaja en el resumen del
 * pedido, en el canal en vivo, en el historial, en la auditoría ni en los registros.
 *
 * @param pin        4 dígitos que el cliente le dice al repartidor al recibir su pedido
 * @param bloqueado  true si se agotaron los intentos y el restaurante debe restablecerlo
 */
public record PinEntregaSPI(String pin, boolean bloqueado) {

    /** El PIN no debe aparecer si el objeto se imprime en un registro. */
    @Override
    public String toString() {
        return "PinEntregaSPI[pin=****, bloqueado=" + bloqueado + "]";
    }
}

package com.restaurante.clientes;

/** Resultado de comprobar el PIN de entrega de un pedido a domicilio. */
public enum ResultadoPin {
    /** El PIN coincide y quedan intentos disponibles. */
    CORRECTO,
    /** El PIN no coincide; el intento quedó contado. */
    INCORRECTO,
    /** Se agotaron los intentos: ya no se acepta ningún PIN hasta que el administrador lo restablezca. */
    BLOQUEADO
}

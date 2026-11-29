package com.restaurante.clientes;

/**
 * Resultado de una comprobación de PIN.
 *
 * @param resultado          qué pasó
 * @param intentosRestantes  intentos que aún quedan antes del bloqueo (0 si está bloqueado)
 */
public record VerificacionPin(ResultadoPin resultado, int intentosRestantes) {
}

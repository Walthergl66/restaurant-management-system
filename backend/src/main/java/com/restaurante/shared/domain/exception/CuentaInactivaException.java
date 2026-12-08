package com.restaurante.shared.domain.exception;

/**
 * La contraseña es correcta, pero la cuenta fue desactivada por un administrador.
 * Se traduce a HTTP 403 con un tipo de problema propio para que los clientes no
 * lo confundan con credenciales incorrectas. Solo se informa tras validar la
 * contraseña, así no revela qué cuentas existen.
 */
public class CuentaInactivaException extends DomainException {

    public CuentaInactivaException(String message) {
        super(message);
    }
}

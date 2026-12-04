package com.restaurante.shared.domain.exception;

/**
 * Rechazo controlado de un pedido a domicilio por cobertura: desactivada, no configurada, ubicación inválida o fuera de zona.
 */
public class CoberturaDomicilioException extends DomainException {

    private final String reason;

    public CoberturaDomicilioException(String reason, String message) {
        super(message);
        this.reason = reason;
    }

    public String getReason() {
        return reason;
    }
}

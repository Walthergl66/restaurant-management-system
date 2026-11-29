package com.restaurante.clientes.application;

import com.restaurante.clientes.ResultadoPin;
import com.restaurante.clientes.VerificacionPin;
import com.restaurante.clientes.domain.PedidoCliente;
import com.restaurante.clientes.infrastructure.PedidoClienteRepository;
import com.restaurante.shared.domain.exception.BusinessRuleException;
import com.restaurante.shared.domain.exception.NotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Comprobación del PIN de entrega con el conteo de intentos en una transacción PROPIA.
 *
 * <p>Es un bean aparte a propósito: {@code REQUIRES_NEW} solo funciona al llamarse a través del proxy de
 * Spring. Así el intento fallido queda guardado aunque quien llama revierta su transacción (por ejemplo al
 * responder 422), y no se puede reintentar sin límite. El caso correcto no escribe nada: la entrega se
 * registra después, atómica con el resto de la operación de quien llama.
 *
 * <p>El conteo es una sola sentencia {@code UPDATE} condicional: dos intentos simultáneos no pueden saltarse
 * el tope de {@link PedidoCliente#MAX_INTENTOS_PIN}.
 */
@Service
public class RegistroIntentosPin {

    /** Valor que nunca coincide con un PIN real: un PIN ausente o mal formado cuenta como intento fallido. */
    private static final String PIN_INVALIDO = "----";

    private final PedidoClienteRepository pedidos;

    public RegistroIntentosPin(PedidoClienteRepository pedidos) {
        this.pedidos = pedidos;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public VerificacionPin verificar(Long pedidoClienteId, String pin) {
        PedidoCliente pedido = pedidos.findById(pedidoClienteId)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + pedidoClienteId));
        if (!"DOMICILIO".equals(pedido.getMetodoEntrega()) || pedido.getPinEntrega() == null) {
            throw new BusinessRuleException("El pedido no tiene PIN de entrega");
        }
        String candidato = pin != null && pin.matches("\\d{4}") ? pin : PIN_INVALIDO;

        int filas = pedidos.registrarIntentoFallido(pedidoClienteId, candidato, PedidoCliente.MAX_INTENTOS_PIN);
        int intentos = pedidos.intentosPin(pedidoClienteId).orElse(0);
        int restantes = Math.max(0, PedidoCliente.MAX_INTENTOS_PIN - intentos);

        if (filas == 1) {
            return new VerificacionPin(ResultadoPin.INCORRECTO, restantes);
        }
        if (intentos >= PedidoCliente.MAX_INTENTOS_PIN) {
            return new VerificacionPin(ResultadoPin.BLOQUEADO, 0);
        }
        return new VerificacionPin(ResultadoPin.CORRECTO, restantes);
    }
}

package com.restaurante.shared.pagos;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Métodos de pago habilitados, configurados en {@code app.pagos.metodos-habilitados} (por defecto efectivo y
 * transferencia). La tarjeta queda pendiente de la pasarela: al habilitarla basta añadirla a la lista. Aplica al
 * cobro en caja, al cobro de los pedidos de la app y a lo que la app del cliente ofrece al pedir.
 *
 * <p>Vive en {@code shared} (módulo abierto) porque lo usan clientes, pagos, cobros y delivery y ninguno puede
 * depender de otro sin formar un ciclo entre módulos.
 *
 * <p>Un nombre desconocido o una lista vacía detienen el arranque: es preferible a aceptar pagos por error.
 */
@Component
public class MetodosPagoHabilitados {

    /** Métodos que el sistema conoce (los mismos de la columna {@code metodo} de tesorería). */
    private static final Set<String> CONOCIDOS = Set.of("EFECTIVO", "TARJETA", "TRANSFERENCIA", "OTRO");

    private final List<String> habilitados;

    public MetodosPagoHabilitados(@Value("${app.pagos.metodos-habilitados:EFECTIVO,TRANSFERENCIA}") String configurados) {
        Set<String> lista = new LinkedHashSet<>();
        for (String nombre : configurados.split(",")) {
            String limpio = nombre.trim().toUpperCase();
            if (limpio.isEmpty()) {
                continue;
            }
            if (!CONOCIDOS.contains(limpio)) {
                throw new IllegalStateException("Método de pago desconocido en app.pagos.metodos-habilitados: " + limpio);
            }
            lista.add(limpio);
        }
        if (lista.isEmpty()) {
            throw new IllegalStateException("app.pagos.metodos-habilitados debe tener al menos un método");
        }
        this.habilitados = List.copyOf(lista);
    }

    /** Nombres de los métodos habilitados, en el orden configurado. */
    public List<String> nombres() {
        return habilitados;
    }

    /** ¿Se acepta este método ahora? Los nombres se comparan sin distinguir mayúsculas. */
    public boolean estaHabilitado(String metodo) {
        return metodo != null && habilitados.contains(metodo.trim().toUpperCase());
    }
}

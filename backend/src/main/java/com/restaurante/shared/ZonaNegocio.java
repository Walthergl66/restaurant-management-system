package com.restaurante.shared;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

/**
 * Zona horaria del negocio (propiedad {@code app.zona-horaria}). Define dónde cae el corte de día: una venta de las
 * 23:30 locales pertenece a ese día aunque en UTC ya sea el siguiente.
 */
@Component
public class ZonaNegocio {

    private final ZoneId zona;

    public ZonaNegocio(@Value("${app.zona-horaria:America/Guayaquil}") String zona) {
        this.zona = ZoneId.of(zona);
    }

    public ZoneId zona() {
        return zona;
    }

    /** Día calendario del instante en la zona del negocio. */
    public LocalDate fecha(Instant instante) {
        return instante.atZone(zona).toLocalDate();
    }
}

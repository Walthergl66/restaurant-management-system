package com.restaurante.shared;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

class ZonaNegocioTest {

    private final ZonaNegocio zonaNegocio = new ZonaNegocio("America/Guayaquil");

    @Test
    void fechaUsaHoraDeEcuador() {
        // 04:30 UTC del 8 es 23:30 del 7 en Guayaquil (UTC-5).
        assertThat(zonaNegocio.fecha(Instant.parse("2026-12-08T04:30:00Z"))).isEqualTo(LocalDate.of(2026, 12, 7));
    }

    @Test
    void fechaAntesDeMedianocheLocal() {
        // 05:00 UTC del 8 es exactamente medianoche local: ya es el día 8.
        assertThat(zonaNegocio.fecha(Instant.parse("2026-12-08T05:00:00Z"))).isEqualTo(LocalDate.of(2026, 12, 8));
    }
}

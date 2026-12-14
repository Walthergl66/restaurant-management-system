package com.restaurante.usuarios;

import com.restaurante.usuarios.domain.Usuario;
import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

class LimiteEnviosCodigoTest {
    @Test
    void esperaUnMinutoYBloqueaQuinceMinutosTrasElTercerEnvio() {
        Usuario usuario = new Usuario("cliente@test.com", "hash", "Cliente", null);
        Instant inicio = Instant.parse("2026-01-01T00:00:00Z");
        assertThat(usuario.registrarEnvioCodigo(true, inicio)).isTrue();
        assertThat(usuario.registrarEnvioCodigo(true, inicio.plusSeconds(59))).isFalse();
        assertThat(usuario.registrarEnvioCodigo(true, inicio.plusSeconds(60))).isTrue();
        assertThat(usuario.registrarEnvioCodigo(true, inicio.plusSeconds(120))).isTrue();
        assertThat(usuario.registrarEnvioCodigo(true, inicio.plusSeconds(120 + 899))).isFalse();
        assertThat(usuario.registrarEnvioCodigo(true, inicio.plusSeconds(120 + 900))).isTrue();
    }

    @Test
    void losTiposSonIndependientesYLaInactividadReiniciaElContador() {
        Usuario usuario = new Usuario("cliente@test.com", "hash", "Cliente", null);
        Instant inicio = Instant.parse("2026-01-01T00:00:00Z");
        assertThat(usuario.registrarEnvioCodigo(true, inicio)).isTrue();
        assertThat(usuario.registrarEnvioCodigo(false, inicio)).isTrue();
        assertThat(usuario.registrarEnvioCodigo(true, inicio.plusSeconds(60))).isTrue();
        assertThat(usuario.registrarEnvioCodigo(true, inicio.plusSeconds(960))).isTrue();
        assertThat(usuario.registrarEnvioCodigo(true, inicio.plusSeconds(1020))).isTrue();
    }
}

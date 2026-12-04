package com.restaurante.usuarios.domain;

import com.restaurante.shared.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * Código de recuperación de contraseña (RF-45): un solo uso, con expiración y
 * guardado como HMAC-SHA-256 para evitar ataques por diccionario contra el código corto.
 */
@Entity
@Table(name = "recuperacion_password", schema = "seguridad")
public class RecuperacionPassword extends BaseEntity {

    @Column(name = "usuario_id", nullable = false)
    private Long usuarioId;

    @Column(name = "token_hash", nullable = false, unique = true, length = 64)
    private String tokenHash;

    @Column(name = "expira_at", nullable = false)
    private Instant expiraAt;

    @Column(nullable = false)
    private boolean usado = false;

    @Column(name = "creado_at", nullable = false, updatable = false)
    private Instant creadoAt;

    protected RecuperacionPassword() {
    }

    public RecuperacionPassword(Long usuarioId, String tokenHash, Instant expiraAt) {
        this.usuarioId = usuarioId;
        this.tokenHash = tokenHash;
        this.expiraAt = expiraAt;
    }

    @PrePersist
    void prePersist() {
        if (creadoAt == null) {
            creadoAt = Instant.now();
        }
    }

    public Long getUsuarioId() {
        return usuarioId;
    }

    public boolean isUsado() {
        return usado;
    }

    public boolean isExpirado() {
        return expiraAt.isBefore(Instant.now());
    }

    public void marcarUsado() {
        this.usado = true;
    }

    /** Calcula un HMAC determinista para almacenar de forma segura el código corto. */
    public static String hash(String token, String secret) {
        try {
            var mac = javax.crypto.Mac.getInstance("HmacSHA256");
            var key = new javax.crypto.spec.SecretKeySpec(
                    secret.getBytes(java.nio.charset.StandardCharsets.UTF_8), "HmacSHA256");
            mac.init(key);
            return java.util.HexFormat.of().formatHex(
                    mac.doFinal(token.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        } catch (java.security.GeneralSecurityException e) {
            throw new IllegalStateException("HMAC-SHA-256 no disponible", e);
        }
    }
}

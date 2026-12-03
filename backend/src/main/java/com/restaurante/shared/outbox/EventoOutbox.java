package com.restaurante.shared.outbox;

import com.restaurante.shared.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.Instant;

/**
 * Evento del outbox (tabla V4). Se escribe en la MISMA transacción que el
 * cambio de negocio que lo origina y lo consumen módulos vecinos: comandas
 * (órdenes de impresión del agente local, tipo {@code comanda}) y clientes
 * (aviso de cambio de estado para STOMP, tipo {@code pedido-cliente-estado}).
 * Vive en {@code shared} para que todos los módulos reutilicen la misma tabla
 * sin crear ciclos de dependencia (RNF-17).
 */
@Entity
@Table(name = "outbox", schema = "auditoria")
public class EventoOutbox extends BaseEntity {

    @Column(nullable = false, length = 40)
    private String tipo;

    @Column(name = "agregado_id", nullable = false, length = 64)
    private String agregadoId;

    @Column(name = "pedido_codigo", length = 40)
    private String pedidoCodigo;

    @Column(name = "numero_comanda")
    private Integer numeroComanda;

    @Column(name = "area_id")
    private Long areaId;

    @Column(name = "area_nombre", length = 80)
    private String areaNombre;

    @Column(nullable = false, length = 80)
    private String evento;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private EstadoOutbox estado = EstadoOutbox.PENDIENTE;

    @Column(nullable = false)
    private int intentos;

    @Column(length = 500)
    private String error;

    @Column(name = "creada_at", nullable = false, updatable = false)
    private Instant creadaAt;

    @Column(name = "procesada_at")
    private Instant procesadaAt;

    /**
     * Versión optimista: el agente de impresión y el difusor de estados
     * pueden acknowledgear el mismo evento a la vez. Sin ella, la segunda
     * escritura pisa a la primera y se pierde el conteo de intentos.
     */
    @Version
    @Column(nullable = false)
    private Long version;

    protected EventoOutbox() {
    }

    public EventoOutbox(String tipo, String agregadoId, String pedidoCodigo,
                        Integer numeroComanda, Long areaId, String areaNombre, String evento) {
        this.tipo = tipo;
        this.agregadoId = agregadoId;
        this.pedidoCodigo = pedidoCodigo;
        this.numeroComanda = numeroComanda;
        this.areaId = areaId;
        this.areaNombre = areaNombre;
        this.evento = evento;
    }

    @PrePersist
    void prePersist() {
        this.creadaAt = Instant.now();
    }

    public void marcarEnviado() {
        this.estado = EstadoOutbox.ENVIADO;
        this.procesadaAt = Instant.now();
    }

    public void marcarFallido(String motivo) {
        this.estado = EstadoOutbox.FALLIDO;
        this.intentos++;
        this.error = motivo;
    }

    /**
     * Un intento fallido que admite reintento: cuenta el intento, guarda el motivo y
     * solo pasa a {@code FALLIDO} al llegar a {@code maxIntentos}; antes queda
     * {@code PENDIENTE} para que el agente vuelva a pedirla.
     */
    public void reportarFallo(String motivo, int maxIntentos) {
        this.intentos++;
        this.error = motivo;
        this.estado = this.intentos >= maxIntentos ? EstadoOutbox.FALLIDO : EstadoOutbox.PENDIENTE;
    }

    public String getTipo() {
        return tipo;
    }

    public String getAgregadoId() {
        return agregadoId;
    }

    public String getPedidoCodigo() {
        return pedidoCodigo;
    }

    public Integer getNumeroComanda() {
        return numeroComanda;
    }

    public Long getAreaId() {
        return areaId;
    }

    public String getAreaNombre() {
        return areaNombre;
    }

    public String getEvento() {
        return evento;
    }

    public EstadoOutbox getEstado() {
        return estado;
    }

    public int getIntentos() {
        return intentos;
    }

    public String getError() {
        return error;
    }

    public Instant getCreadaAt() {
        return creadaAt;
    }

    public Instant getProcesadaAt() {
        return procesadaAt;
    }
}
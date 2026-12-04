package com.restaurante.comandas.domain;

import com.restaurante.shared.domain.AuditableEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "reimpresiones_comanda", schema = "auditoria")
public class ReimpresionComanda extends AuditableEntity {

    @Column(name = "comanda_id", nullable = false)
    private Long comandaId;

    @Column(name = "numero_comanda", nullable = false)
    private Integer numeroComanda;

    @Column(name = "pedido_codigo", nullable = false, length = 40)
    private String pedidoCodigo;

    @Column(name = "solicitado_por", nullable = false, length = 100)
    private String solicitadoPor;

    @Column(name = "rol_solicitante", length = 100)
    private String rolSolicitante;

    @Column(name = "motivo", length = 500)
    private String motivo;

    @Column(name = "outbox_evento_id")
    private Long outboxEventoId;

    @Column(name = "estado_procesamiento", nullable = false, length = 30)
    private String estadoProcesamiento = "PENDIENTE";

    @Column(name = "error", length = 500)
    private String error;

    @Column(name = "procesada_at")
    private Instant procesadaAt;

    protected ReimpresionComanda() {}

    public ReimpresionComanda(Long comandaId, Integer numeroComanda, String pedidoCodigo,
                              String solicitadoPor, String rolSolicitante, String motivo, Long outboxEventoId) {
        this.comandaId = comandaId;
        this.numeroComanda = numeroComanda;
        this.pedidoCodigo = pedidoCodigo;
        this.solicitadoPor = solicitadoPor;
        this.rolSolicitante = rolSolicitante;
        this.motivo = motivo;
        this.outboxEventoId = outboxEventoId;
        this.estadoProcesamiento = "PENDIENTE";
    }

    public void marcarEnviado() {
        this.estadoProcesamiento = "ENVIADO";
        this.procesadaAt = Instant.now();
        this.error = null;
    }

    public void marcarFallido(String error) {
        this.estadoProcesamiento = "FALLIDO";
        this.procesadaAt = Instant.now();
        this.error = error;
    }

    public Long getComandaId() { return comandaId; }
    public Integer getNumeroComanda() { return numeroComanda; }
    public String getPedidoCodigo() { return pedidoCodigo; }
    public String getSolicitadoPor() { return solicitadoPor; }
    public String getRolSolicitante() { return rolSolicitante; }
    public String getMotivo() { return motivo; }
    public Long getOutboxEventoId() { return outboxEventoId; }
    public String getEstadoProcesamiento() { return estadoProcesamiento; }
    public String getError() { return error; }
    public Instant getProcesadaAt() { return procesadaAt; }
}

package com.restaurante.ventas.domain;

import com.restaurante.shared.domain.BaseEntity;
import com.restaurante.shared.domain.Money;
import com.restaurante.shared.infrastructure.MoneyConverter;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import java.time.Instant;
import java.time.LocalDate;

/**
 * Venta de un pedido completado (entregado y cobrado). Una sola fila por pedido: {@code (origen, referencia)} es único
 * y la fila no se modifica después. {@code fecha} es el día local del negocio de {@code completadoAt}.
 */
@Entity
@Table(name = "ventas_completadas", schema = "tesoreria")
public class VentaCompletada extends BaseEntity {

    public static final String MESA = "MESA";
    public static final String APP = "APP";

    @Column(nullable = false, length = 10, updatable = false)
    private String origen;

    /** Código del pedido (de mesa o de la app). */
    @Column(nullable = false, length = 40, updatable = false)
    private String referencia;

    @Convert(converter = MoneyConverter.class)
    @Column(nullable = false, updatable = false)
    private Money monto;

    @Column(name = "completado_at", nullable = false, updatable = false)
    private Instant completadoAt;

    @Column(nullable = false, updatable = false)
    private LocalDate fecha;

    protected VentaCompletada() {
    }

    public VentaCompletada(String origen, String referencia, Money monto, Instant completadoAt, LocalDate fecha) {
        this.origen = origen;
        this.referencia = referencia;
        this.monto = monto;
        this.completadoAt = completadoAt;
        this.fecha = fecha;
    }

    public String getOrigen() {
        return origen;
    }

    public String getReferencia() {
        return referencia;
    }

    public Money getMonto() {
        return monto;
    }

    public Instant getCompletadoAt() {
        return completadoAt;
    }

    public LocalDate getFecha() {
        return fecha;
    }
}

package com.restaurante.caja.domain;

import com.restaurante.shared.domain.BaseEntity;
import com.restaurante.shared.domain.Money;
import com.restaurante.shared.infrastructure.MoneyConverter;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "arqueo_denominaciones", schema = "tesoreria")
public class ArqueoDenominacion extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "arqueo_id", nullable = false)
    private ArqueoCaja arqueo;

    @Column(name = "tipo", nullable = false, length = 10)
    private String tipo; // BILLETE | MONEDA

    @Convert(converter = MoneyConverter.class)
    @Column(name = "valor_nominal", nullable = false, precision = 12, scale = 2)
    private Money valorNominal;

    @Column(name = "cantidad", nullable = false)
    private Integer cantidad;

    @Convert(converter = MoneyConverter.class)
    @Column(name = "subtotal", nullable = false, precision = 12, scale = 2)
    private Money subtotal;

    protected ArqueoDenominacion() {}

    public ArqueoDenominacion(String tipo, Money valorNominal, Integer cantidad) {
        this.tipo = tipo;
        this.valorNominal = valorNominal;
        this.cantidad = cantidad;
        this.subtotal = valorNominal.multiply(java.math.BigDecimal.valueOf(cantidad));
    }

    void setArqueo(ArqueoCaja arqueo) { this.arqueo = arqueo; }

    public String getTipo() { return tipo; }
    public Money getValorNominal() { return valorNominal; }
    public Integer getCantidad() { return cantidad; }
    public Money getSubtotal() { return subtotal; }
}

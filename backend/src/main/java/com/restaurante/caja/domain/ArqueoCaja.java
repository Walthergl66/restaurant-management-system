package com.restaurante.caja.domain;

import com.restaurante.shared.domain.AuditableEntity;
import com.restaurante.shared.domain.Money;
import com.restaurante.shared.infrastructure.MoneyConverter;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "arqueos_caja", schema = "tesoreria")
public class ArqueoCaja extends AuditableEntity {

    @Column(name = "caja_id", nullable = false)
    private Long cajaId;

    @Column(name = "usuario", nullable = false, length = 100)
    private String usuario;

    @Column(name = "metodo_conteo", nullable = false, length = 20)
    private String metodoConteo; // MANUAL | DENOMINACIONES

    @Convert(converter = MoneyConverter.class)
    @Column(name = "efectivo_esperado", nullable = false, precision = 12, scale = 2)
    private Money efectivoEsperado;

    @Convert(converter = MoneyConverter.class)
    @Column(name = "efectivo_contado", nullable = false, precision = 12, scale = 2)
    private Money efectivoContado;

    @Convert(converter = MoneyConverter.class)
    @Column(name = "diferencia", nullable = false, precision = 12, scale = 2)
    private Money diferencia;

    @Column(name = "resultado", nullable = false, length = 20)
    private String resultado; // CUADRADA | FALTANTE | SOBRANTE

    @Column(name = "observaciones", length = 500)
    private String observaciones;

    @OneToMany(mappedBy = "arqueo", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    private List<ArqueoDenominacion> denominaciones = new ArrayList<>();

    protected ArqueoCaja() {}

    public ArqueoCaja(Long cajaId, String usuario, String metodoConteo, Money efectivoEsperado,
                      Money efectivoContado, String observaciones) {
        this.cajaId = cajaId;
        this.usuario = usuario;
        this.metodoConteo = metodoConteo;
        this.efectivoEsperado = efectivoEsperado;
        this.efectivoContado = efectivoContado;
        this.diferencia = efectivoContado.subtract(efectivoEsperado);
        this.resultado = calcularResultado(this.diferencia);
        this.observaciones = observaciones;
    }

    public static String calcularResultado(Money diferencia) {
        if (diferencia.getAmount().signum() == 0) return "CUADRADA";
        if (diferencia.getAmount().signum() < 0) return "FALTANTE";
        return "SOBRANTE";
    }

    public void agregarDenominacion(ArqueoDenominacion d) {
        d.setArqueo(this);
        denominaciones.add(d);
    }

    public Long getCajaId() { return cajaId; }
    public String getUsuario() { return usuario; }
    public String getMetodoConteo() { return metodoConteo; }
    public Money getEfectivoEsperado() { return efectivoEsperado; }
    public Money getEfectivoContado() { return efectivoContado; }
    public Money getDiferencia() { return diferencia; }
    public String getResultado() { return resultado; }
    public String getObservaciones() { return observaciones; }
    public List<ArqueoDenominacion> getDenominaciones() { return denominaciones; }
}

package com.restaurante.comandas.domain;

import com.restaurante.shared.domain.AuditableEntity;
import com.restaurante.shared.domain.exception.BusinessRuleException;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Comanda de preparación de un área. Hay UNA por (pedido, área): la restricción
 * única en la base protege de duplicados aunque el evento se reintente.
 */
@Entity
@Table(name = "comandas", schema = "operaciones")
public class Comanda extends AuditableEntity {

    @Column(name = "pedido_codigo", nullable = false, length = 40)
    private String pedidoCodigo;

    @Column(name = "numero_comanda", nullable = false)
    private int numeroComanda;

    @Column(name = "area_id", nullable = false)
    private Long areaId;

    @Column(name = "area_nombre", nullable = false, length = 80)
    private String areaNombre;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TipoComanda tipo = TipoComanda.ORDEN;

    @Column(name = "anulacion_id")
    private Long anulacionId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ComandaEstado estado = ComandaEstado.PENDIENTE;

    @Column(name = "iniciado_preparacion_at")
    private java.time.Instant iniciadoPreparacionAt;

    @Column(name = "listo_at")
    private java.time.Instant listoAt;

    /**
     * Versión optimista: dos terminals de cocina pueden mover la misma comanda
     * a la vez. Sin ella, la segunda escritura pisa a la primera sin avisar y
     * la comanda retrocede de LISTO a EN_PREPARACION.
     */
    @Version
    @Column(nullable = false)
    private Long version;

    @OneToMany(mappedBy = "comanda", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("orden")
    private Set<ComandaLinea> lineas = new LinkedHashSet<>();

    protected Comanda() {
    }

    public Comanda(String pedidoCodigo, int numeroComanda, Long areaId, String areaNombre) {
        this(pedidoCodigo, numeroComanda, areaId, areaNombre, TipoComanda.ORDEN, null);
    }

    public Comanda(String pedidoCodigo, int numeroComanda, Long areaId, String areaNombre,
                   TipoComanda tipo, Long anulacionId) {
        this.pedidoCodigo = pedidoCodigo;
        this.numeroComanda = numeroComanda;
        this.areaId = areaId;
        this.areaNombre = areaNombre;
        this.tipo = tipo;
        this.anulacionId = anulacionId;
    }

    public void agregarLinea(ComandaLinea linea) {
        linea.agregarAComanda(this);
        lineas.add(linea);
    }

    public void marcarEnPreparacion() {
        if (estado != ComandaEstado.PENDIENTE && estado != ComandaEstado.EN_PREPARACION) {
            throw new BusinessRuleException(
                    "Una comanda " + estado.name().toLowerCase() + " no puede volver a preparación");
        }
        this.estado = ComandaEstado.EN_PREPARACION;
        if (this.iniciadoPreparacionAt == null) {
            this.iniciadoPreparacionAt = java.time.Instant.now();
        }
    }

    /**
     * Una orden debe pasar antes por preparación. La comanda de cancelación no se
     * prepara: es un aviso para la cocina, así que "listo" significa "enterado" y
     * puede darse directamente desde PENDIENTE.
     */
    public void marcarListo() {
        boolean avisoEnterado = tipo == TipoComanda.CANCELACION && estado == ComandaEstado.PENDIENTE;
        if (estado != ComandaEstado.EN_PREPARACION && estado != ComandaEstado.LISTO && !avisoEnterado) {
            throw new BusinessRuleException(
                    "Una comanda " + estado.name().toLowerCase() + " no puede marcarse lista");
        }
        if (this.iniciadoPreparacionAt == null && estado == ComandaEstado.PENDIENTE && !avisoEnterado) {
            // No debería ocurrir por la regla de negocio, pero se conserva consistencia.
            this.iniciadoPreparacionAt = java.time.Instant.now();
        }
        this.estado = ComandaEstado.LISTO;
        if (this.listoAt == null) {
            this.listoAt = java.time.Instant.now();
        }
    }

    public String getPedidoCodigo() {
        return pedidoCodigo;
    }

    public int getNumeroComanda() {
        return numeroComanda;
    }

    public Long getAreaId() {
        return areaId;
    }

    public String getAreaNombre() {
        return areaNombre;
    }

    public ComandaEstado getEstado() {
        return estado;
    }

    public TipoComanda getTipo() {
        return tipo;
    }

    public Long getAnulacionId() {
        return anulacionId;
    }

    public java.time.Instant getIniciadoPreparacionAt() {
        return iniciadoPreparacionAt;
    }

    public java.time.Instant getListoAt() {
        return listoAt;
    }

    public List<ComandaLinea> getLineas() {
        return List.copyOf(lineas);
    }
}
package com.restaurante.cobros.domain;

import com.restaurante.shared.domain.AuditableEntity;
import com.restaurante.shared.domain.Money;
import com.restaurante.shared.domain.exception.BusinessRuleException;
import com.restaurante.shared.infrastructure.MoneyConverter;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.Instant;

/**
 * Cobro de un pedido de la app (retiro o domicilio). Un pedido tiene a lo sumo uno.
 *
 * <p>En caja se crea ya {@code PAGADO}. El efectivo que cobra un repartidor contra entrega nace
 * {@code POR_RENDIR} y pasa a {@code PAGADO} cuando el cajero recibe el dinero.
 */
@Entity
@Table(name = "cobros_pedido_app", schema = "tesoreria")
public class CobroPedidoApp extends AuditableEntity {

    @Column(name = "pedido_cliente_id", nullable = false, unique = true)
    private Long pedidoClienteId;

    @Column(nullable = false, length = 20)
    private String metodo;

    @Convert(converter = MoneyConverter.class)
    @Column(nullable = false)
    private Money monto;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private EstadoCobro estado;

    /** Usuario que cobró: el cajero en caja, o el repartidor contra entrega. */
    @Column(name = "cobrado_por", nullable = false, length = 50)
    private String cobradoPor;

    @Column(name = "repartidor_id")
    private Long repartidorId;

    /** Referencia de la transferencia (solo transferencias). */
    @Column(length = 80)
    private String referencia;

    @Column(name = "caja_id")
    private Long cajaId;

    @Column(name = "recibido_por", length = 50)
    private String recibidoPor;

    @Convert(converter = MoneyConverter.class)
    @Column(name = "monto_recibido")
    private Money montoRecibido;

    @Column(name = "motivo_diferencia", length = 200)
    private String motivoDiferencia;

    @Column(name = "pagado_at")
    private Instant pagadoAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    protected CobroPedidoApp() {
    }

    /** Cobro hecho por el cajero en caja: nace pagado y con su ingreso en la caja. */
    public static CobroPedidoApp pagadoEnCaja(Long pedidoClienteId, String metodo, Money monto, String cajero,
                                              String referencia, Long cajaId) {
        CobroPedidoApp cobro = new CobroPedidoApp();
        cobro.pedidoClienteId = pedidoClienteId;
        cobro.metodo = metodo;
        cobro.monto = monto;
        cobro.estado = EstadoCobro.PAGADO;
        cobro.cobradoPor = cajero;
        cobro.referencia = referencia;
        cobro.cajaId = cajaId;
        cobro.recibidoPor = cajero;
        cobro.montoRecibido = monto;
        cobro.pagadoAt = Instant.now();
        return cobro;
    }

    /**
     * Efectivo que el repartidor cobró al entregar un domicilio. Queda {@code POR_RENDIR} a su nombre hasta que el
     * cajero reciba el dinero.
     */
    public static CobroPedidoApp contraEntrega(Long pedidoClienteId, Money monto, Long repartidorId, String repartidor) {
        CobroPedidoApp cobro = new CobroPedidoApp();
        cobro.pedidoClienteId = pedidoClienteId;
        cobro.metodo = "EFECTIVO";
        cobro.monto = monto;
        cobro.estado = EstadoCobro.POR_RENDIR;
        cobro.cobradoPor = repartidor;
        cobro.repartidorId = repartidorId;
        return cobro;
    }

    /**
     * El cajero recibe del repartidor el efectivo de este cobro: pasa a {@code PAGADO} y queda registrado en la caja. Si
     * lo recibido difiere de lo cobrado hace falta indicar el motivo (queda auditado a nombre del repartidor).
     */
    public void recibir(Money recibido, String motivo, String cajero, Long idCaja) {
        if (estado != EstadoCobro.POR_RENDIR) {
            throw new BusinessRuleException("Este cobro ya fue recibido por el cajero");
        }
        boolean difiere = recibido.compareTo(monto) != 0;
        String motivoLimpio = motivo == null ? null : motivo.trim();
        if (difiere && (motivoLimpio == null || motivoLimpio.isEmpty())) {
            throw new BusinessRuleException("El monto recibido difiere de lo cobrado: indica el motivo");
        }
        this.estado = EstadoCobro.PAGADO;
        this.montoRecibido = recibido;
        this.motivoDiferencia = difiere ? motivoLimpio : null;
        this.recibidoPor = cajero;
        this.cajaId = idCaja;
        this.pagadoAt = Instant.now();
    }

    public Long getPedidoClienteId() { return pedidoClienteId; }
    public String getMetodo() { return metodo; }
    public Money getMonto() { return monto; }
    public EstadoCobro getEstado() { return estado; }
    public String getCobradoPor() { return cobradoPor; }
    public Long getRepartidorId() { return repartidorId; }
    public String getReferencia() { return referencia; }
    public Long getCajaId() { return cajaId; }
    public String getRecibidoPor() { return recibidoPor; }
    public Money getMontoRecibido() { return montoRecibido; }
    public String getMotivoDiferencia() { return motivoDiferencia; }
    public Instant getPagadoAt() { return pagadoAt; }
}

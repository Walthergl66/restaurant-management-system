package com.restaurante.clientes.domain;

import com.restaurante.shared.domain.BaseEntity;
import com.restaurante.shared.domain.Money;
import com.restaurante.shared.domain.exception.BusinessRuleException;
import com.restaurante.shared.infrastructure.MoneyConverter;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.Set;

/**
 * Pedido del cliente. RF-40..45: BORRADOR -> CONFIRMADO -> EN_PREPARACION -> LISTO -> ENTREGADO.
 * El domicilio añade ENVIADO entre LISTO y ENTREGADO y un PIN de 4 dígitos que solo conoce el cliente.
 * Transiciones en UNA sola clase (misma regla que Pedido). Idempotencia RF-41: UNIQUE(cliente_id, idempotency_key).
 */
@Entity
@Table(name = "pedidos_clientes", schema = "comercial")
public class PedidoCliente extends BaseEntity {

    /** Intentos fallidos de PIN que se toleran antes de bloquear la entrega. */
    public static final int MAX_INTENTOS_PIN = 5;

    private static final SecureRandom ALEATORIO = new SecureRandom();

    @Column(nullable = false, unique = true, length = 40)
    private String codigo;

    @Column(name = "cliente_id", nullable = false)
    private Long clienteId;

    @Column(name = "metodo_pago", nullable = false, length = 20)
    private String metodoPago;

    @Column(name = "metodo_entrega", nullable = false, length = 20)
    private String metodoEntrega;

    @Column(name = "direccion_id")
    private Long direccionId;

    @Column(name = "direccion_texto", length = 200)
    private String direccionTexto;

    @Column(length = 200)
    private String referencia;

    @Column(length = 500)
    private String observaciones;

    @Column(precision = 10, scale = 7)
    private BigDecimal lat;

    @Column(precision = 10, scale = 7)
    private BigDecimal lng;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private EstadoPedidoCliente estado = EstadoPedidoCliente.BORRADOR;

    @Column(name = "idempotency_key", nullable = false, length = 100)
    private String idempotencyKey;

    /** Recargo de entrega congelado al confirmar (0 para RETIRAR). */
    @Convert(converter = MoneyConverter.class)
    @Column(name = "costo_entrega", nullable = false)
    private Money costoEntrega = Money.ZERO;

    /** PIN de entrega (solo DOMICILIO): lo ve únicamente el cliente y se lo dice al repartidor. */
    @Column(name = "pin_entrega", length = 4)
    private String pinEntrega;

    @Column(name = "intentos_pin", nullable = false)
    private int intentosPin = 0;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    @Column(name = "confirmado_at")
    private Instant confirmadoAt;

    /** Instante de la primera entrega (mostrador o repartidor); no cambia después. */
    @Column(name = "entregado_at")
    private Instant entregadoAt;

    /** Instante en que se registró el cobro (caja o contra entrega); la rendición no lo mueve. */
    @Column(name = "cobrado_at")
    private Instant cobradoAt;

    @Column(name = "no_cobrado_at")
    private Instant noCobradoAt;

    /** Instante en que el pedido quedó entregado Y cobrado (el más tardío de los dos); no cambia después. */
    @Column(name = "completado_at")
    private Instant completadoAt;

    @Column(name = "creado_at", nullable = false, updatable = false)
    private Instant creadoAt;

    @Column(name = "actualizado_at", nullable = false)
    private Instant actualizadoAt;

    @OneToMany(mappedBy = "pedido", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @OrderBy("id")
    private Set<PedidoClienteLinea> lineas = new LinkedHashSet<>();

    protected PedidoCliente() {
    }

    public PedidoCliente(String codigo, Long clienteId, String metodoPago, String metodoEntrega,
                         Long direccionId, String idempotencyKey) {
        this.codigo = codigo;
        this.clienteId = clienteId;
        this.metodoPago = metodoPago;
        this.metodoEntrega = metodoEntrega;
        this.direccionId = direccionId;
        this.idempotencyKey = idempotencyKey;
        this.estado = EstadoPedidoCliente.BORRADOR;
    }

    @PrePersist
    void prePersist() {
        Instant now = Instant.now();
        if (creadoAt == null) creadoAt = now;
        if (actualizadoAt == null) actualizadoAt = now;
    }

    @PreUpdate
    void preUpdate() {
        actualizadoAt = Instant.now();
    }

    // ---- transiciones en una sola clase ----

    /**
     * Confirma el pedido y CONGELA el costo de entrega: {@code recargoDomicilio}
     * si el método de entrega es DOMICILIO, cero en otro caso. El recargo lo
     * decide la capa de servicio (config), el dominio no lee propiedades. El
     * congelado ocurre SOLO en la transición BORRADOR -> CONFIRMADO: un reintento
     * idempotente (misma clave) retorna temprano y NO vuelve a sumar el recargo.
     */
    public void confirmar(String claveReintento, Money recargoDomicilio) {
        if (estado != EstadoPedidoCliente.BORRADOR) {
            if (!idempotencyKey.equals(claveReintento)) {
                throw new BusinessRuleException("409 RF-41: clave idempotencia distinta (RF-24/25)");
            }
            return; // idempotente 200
        }
        if (lineas.isEmpty()) {
            throw new BusinessRuleException("RF-41: carrito vacío, no se confirma");
        }
        this.costoEntrega = "DOMICILIO".equals(metodoEntrega) ? recargoDomicilio : Money.ZERO;
        this.estado = EstadoPedidoCliente.CONFIRMADO;
        this.confirmadoAt = Instant.now();
        if ("DOMICILIO".equals(metodoEntrega)) {
            this.pinEntrega = nuevoPin();
            this.intentosPin = 0;
        }
    }

    /**
     * Igual que {@link #confirmar()} en cuanto a reintentos: la cocina repite
     * el paso de la comanda (se quedó sin red a media confirmación, o pulsó
     * dos veces el botón), y un reintento no puede costarle el pedido al
     * cliente. Por eso se acepta el estado que ya se pidió, igual que hace
     * {@code Pedido} para los pedidos presenciales.
     */
    public void marcarEnPreparacion() {
        if (estado != EstadoPedidoCliente.CONFIRMADO
                && estado != EstadoPedidoCliente.EN_PREPARACION
                && estado != EstadoPedidoCliente.LISTO
                && estado != EstadoPedidoCliente.ENVIADO) {
            throw new BusinessRuleException("Solo un pedido confirmado puede pasar a preparación (estado actual: " + estado + ")");
        }
        if (estado == EstadoPedidoCliente.CONFIRMADO) {
            this.estado = EstadoPedidoCliente.EN_PREPARACION;
        }
    }

    public void marcarListo() {
        if (estado != EstadoPedidoCliente.EN_PREPARACION && estado != EstadoPedidoCliente.LISTO
                && estado != EstadoPedidoCliente.ENVIADO) {
            throw new BusinessRuleException("Solo un pedido en preparación puede marcarse como listo (estado actual: " + estado + ")");
        }
        if (estado == EstadoPedidoCliente.EN_PREPARACION) {
            this.estado = EstadoPedidoCliente.LISTO;
        }
    }

    /**
     * LISTO -> ENTREGADO. Devuelve true si con esta entrega el pedido quedó completado (ya estaba cobrado).
     */
    public boolean entregar(Instant ahora) {
        if (estado != EstadoPedidoCliente.LISTO) {
            throw new BusinessRuleException("Solo LISTO -> ENTREGADO (actual=" + estado + ")");
        }
        this.estado = EstadoPedidoCliente.ENTREGADO;
        return registrarEntrega(ahora);
    }

    /**
     * Registra el cobro del pedido (en caja o contra entrega). Idempotente. No cambia el estado: la app no
     * entrega sola al cobrar. Un pedido cobrado cuenta como venta en ese instante, esté o no entregado.
     * Devuelve true si con este cobro el pedido quedó completado.
     */
    public boolean marcarCobrado(Instant ahora) {
        if (noCobradoAt != null) {
            throw new BusinessRuleException("Este pedido ya no se puede cobrar: pasó más de un día sin cobrarse");
        }
        if (cobradoAt == null) {
            this.cobradoAt = ahora;
        }
        if (estado == EstadoPedidoCliente.ENTREGADO && entregadoAt == null) {
            // Pedido entregado antes de existir entregado_at: su entrega se fija en el cobro.
            this.entregadoAt = ahora;
        }
        if (completadoAt != null) {
            return false;
        }
        this.completadoAt = entregadoAt != null && entregadoAt.isAfter(cobradoAt) ? entregadoAt : cobradoAt;
        return true;
    }

    /** Marca el pedido como no cobrado (pasó un día sin cobrarse). Devuelve false si ya estaba cobrado o marcado. */
    public boolean marcarNoCobrado(Instant ahora) {
        if (cobradoAt != null || noCobradoAt != null) {
            return false;
        }
        this.noCobradoAt = ahora;
        return true;
    }

    public Instant getNoCobradoAt() { return noCobradoAt; }

    private boolean registrarEntrega(Instant ahora) {
        if (entregadoAt == null) {
            this.entregadoAt = ahora;
        }
        return completarSiCorresponde();
    }

    private boolean completarSiCorresponde() {
        if (completadoAt != null || entregadoAt == null || cobradoAt == null) {
            return false;
        }
        this.completadoAt = entregadoAt.isAfter(cobradoAt) ? entregadoAt : cobradoAt;
        return true;
    }

    /**
     * Entrega en el mostrador (mesero o cocina): solo para pedidos de RETIRAR, de LISTO a ENTREGADO.
     * Idempotente sobre ENTREGADO. El domicilio no pasa por aquí: lo entrega el repartidor.
     */
    public boolean entregarEnMostrador(Instant ahora) {
        if (!"RETIRAR".equals(metodoEntrega)) {
            throw new BusinessRuleException("El domicilio lo entrega el repartidor");
        }
        if (estado == EstadoPedidoCliente.ENTREGADO) {
            return registrarEntrega(ahora);
        }
        return entregar(ahora);
    }

    /**
     * Cocina o mesero envían el domicilio para entrega: LISTO -> ENVIADO. Solo DOMICILIO. Idempotente sobre
     * ENVIADO, por si se repite el toque sin red.
     */
    public void despachar() {
        if (!"DOMICILIO".equals(metodoEntrega)) {
            throw new BusinessRuleException("Solo un pedido a domicilio se envía para entrega");
        }
        if (estado == EstadoPedidoCliente.ENVIADO) {
            return;
        }
        if (estado != EstadoPedidoCliente.LISTO) {
            throw new BusinessRuleException("Solo un pedido listo puede enviarse para entrega (estado actual: " + estado + ")");
        }
        this.estado = EstadoPedidoCliente.ENVIADO;
    }

    /**
     * El repartidor entregó el domicilio (con el PIN correcto): ENVIADO o LISTO -> ENTREGADO. LISTO se admite
     * porque el administrador puede asignar un pedido sin despacharlo. Idempotente sobre ENTREGADO.
     */
    public boolean entregarPorRepartidor(Instant ahora) {
        if (!"DOMICILIO".equals(metodoEntrega)) {
            throw new BusinessRuleException("Solo el domicilio lo entrega el repartidor");
        }
        if (estado == EstadoPedidoCliente.ENTREGADO) {
            return registrarEntrega(ahora);
        }
        if (estado != EstadoPedidoCliente.ENVIADO && estado != EstadoPedidoCliente.LISTO) {
            throw new BusinessRuleException("El pedido aún no está listo para entregarse (estado actual: " + estado + ")");
        }
        this.estado = EstadoPedidoCliente.ENTREGADO;
        return registrarEntrega(ahora);
    }

    /** Genera un PIN nuevo y reinicia los intentos (lo usa el administrador cuando el PIN quedó bloqueado). */
    public void restablecerPin() {
        if (!"DOMICILIO".equals(metodoEntrega)) {
            throw new BusinessRuleException("Solo un pedido a domicilio tiene PIN de entrega");
        }
        this.pinEntrega = nuevoPin();
        this.intentosPin = 0;
    }

    public boolean pinBloqueado() {
        return intentosPin >= MAX_INTENTOS_PIN;
    }

    private static String nuevoPin() {
        return String.format("%04d", ALEATORIO.nextInt(10_000));
    }

    public void anular() {
        if (estado != EstadoPedidoCliente.BORRADOR) {
            throw new BusinessRuleException("Solo BORRADOR se puede anular");
        }
        this.estado = EstadoPedidoCliente.ANULADO;
    }

    public void agregarLinea(PedidoClienteLinea linea) {
        if (estado != EstadoPedidoCliente.BORRADOR) {
            throw new BusinessRuleException("No se puede agregar línea a pedido " + estado);
        }
        linea.setPedido(this);
        lineas.add(linea);
    }

    // getters
    public String getCodigo() { return codigo; }
    public Long getClienteId() { return clienteId; }
    public String getMetodoPago() { return metodoPago; }
    public String getMetodoEntrega() { return metodoEntrega; }
    public Long getDireccionId() { return direccionId; }
    public String getDireccionTexto() { return direccionTexto; }
    public String getReferencia() { return referencia; }
    public String getObservaciones() { return observaciones; }
    public BigDecimal getLat() { return lat; }
    public BigDecimal getLng() { return lng; }

    public void setDireccionSnapshot(String direccionTexto, String referencia, String observaciones,
                                    BigDecimal lat, BigDecimal lng) {
        this.direccionTexto = direccionTexto;
        this.referencia = referencia;
        this.observaciones = observaciones;
        this.lat = lat;
        this.lng = lng;
    }
    public EstadoPedidoCliente getEstado() { return estado; }
    public String getPinEntrega() { return pinEntrega; }
    public int getIntentosPin() { return intentosPin; }
    public String getIdempotencyKey() { return idempotencyKey; }
    public Money getCostoEntrega() { return costoEntrega == null ? Money.ZERO : costoEntrega; }
    public Long getVersion() { return version; }
    public Instant getConfirmadoAt() { return confirmadoAt; }
    public Instant getEntregadoAt() { return entregadoAt; }
    public Instant getCobradoAt() { return cobradoAt; }
    public Instant getCompletadoAt() { return completadoAt; }
    public Instant getCreadoAt() { return creadoAt; }
    public Instant getActualizadoAt() { return actualizadoAt; }
    public Set<PedidoClienteLinea> getLineas() { return Set.copyOf(lineas); }
}

package com.restaurante.clientes;

import com.restaurante.catalogo.ProductoParaPedido;
import com.restaurante.clientes.domain.PedidoClienteTablet;
import com.restaurante.clientes.web.ConfirmarPedidoClienteRequest;
import com.restaurante.clientes.web.CrearPedidoClienteRequest;
import com.restaurante.clientes.web.NuevaDireccionClienteRequest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.List;

/** RF-43/RF-40 a RF-45: SPI &uacute;nico que la app del cliente (RF-40..45) y
 *  la tablet del mesero (RF-44/45 RF-24/25) consumen del m&oacute;dulo
 *  clientes. Contrato p&uacute;blico sin importar paquetes internos
 *  {@code com.restaurante.clientes.domain|application|web|infrastructure}
 *  (RF-06/09/22/23/26/41 regla de modularidad RF-22/23).

 *  <p>Regla &uacute;nica de dinero (RF-09/22/23/26/41/44 RF-40..45): todo monto
 *  del carrito/pedido se congela con {@code Money} del SPI shared (nunca
 *  {@code double}, {@code BigDecimal} suelto o {@code double}) — RF-41
 *  confirmaci&oacute;n congelada idempotente RF-24/25.</p>
 */
public interface Clientes {

    /** RF-40: carrito del cliente (BORRADOR). */
    CarritoClienteSPI carrito(Long clienteId);

    /** RF-40: menú visible desde la app (catálogo SPI). */
    List<ProductoParaPedido> menu();

    /** RF-41: crear pedido (carrito -> BORRADOR) con idempotencia. */
    PedidoClienteSPI crearPedido(Long clienteId, CrearPedidoClienteRequest request);

    /** RF-41: confirmar con Money congelado, idempotente 200 / 409.
     *  Autorización por propietario: el pedido debe pertenecer a clienteId (A-01). */
    PedidoClienteSPI confirmar(Long clienteId, String codigo, ConfirmarPedidoClienteRequest request);

    /** RF-41 legacy: confirmar con clave suelta (tablet). */
    PedidoClienteTablet confirmar(String codigo, Object idempotencyKey);

    /** RF-40/41: pedir por c&oacute;digo (men&uacute; RF-43/cat&aacute;logo SPI
     *  RF-09/41/42). */
    PedidoClienteTablet pedidoPorCodigo(String codigo);

    /** RF-41 SPI para el controlador (estado en vivo). Autorización por
     *  propietario: el pedido debe pertenecer a clienteId (A-01). */
    PedidoClienteSPI pedidoSPIporCodigo(Long clienteId, String codigo);

    /** RF-44: tablet marca EN_PREPARACION (RF-24). */
    PedidoClienteSPI marcarEnPreparacion(String codigo);

    /** RF-44: tablet marca LISTO (RF-25). */
    PedidoClienteSPI marcarListo(String codigo);

    /** RF-45: historial del cliente paginado (A-10: sin N+1 y con tamaño de
     *  página acotado). */
    Page<PedidoClienteSPI> historial(Long clienteId, Pageable pageable);

    /** RF-42: nueva dirección para domicilio. */
    DireccionClienteSPI nuevaDireccion(Long clienteId, NuevaDireccionClienteRequest request);

    /** RF-42: direcciones activas del cliente para elegir en el checkout. */
    List<DireccionClienteSPI> direcciones(Long clienteId);

    /** RF-45: métodos de pago guardados del cliente (metadata no sensible). */
    List<MetodoPagoClienteSPI> metodosPago(Long clienteId);

    /** RF-45: guarda un método de pago del cliente (solo metadata). */
    MetodoPagoClienteSPI nuevoMetodoPago(Long clienteId, String tipo, String alias,
                                         String ultimos4, Boolean predeterminado);

    /** RF-45: desactiva un método de pago propio del cliente. */
    void eliminarMetodoPago(Long clienteId, Long metodoId);

    /** RF-45: perfil del cliente (cédula, celular, nombre). */
    ClientePerfilSPI perfil(Long clienteId);

    /** RF-45: actualiza celular y/o correo (correo requiere re-verificación). */
    ClientePerfilSPI actualizarPerfil(Long clienteId, com.restaurante.clientes.ActualizarPerfilRequest request);

    /** Resuelve el clienteId real (BD) a partir del username del JWT. */
    Long resolverClienteId(String username);

    /** Delivery (Fase 3): pedidos a DOMICILIO en estado LISTO, candidatos a
     *  reparto, con sus datos de entrega. El módulo delivery filtra los que ya
     *  tienen una asignación activa; aquí solo se aporta el criterio de
     *  preparación ('listo para reparto' = DOMICILIO + LISTO o ENVIADO, que el administrador puede
     *  asignar) sin tocarlo. */
    List<PedidoDomicilioSPI> pedidosDomicilioListos();
    /** Cobros: datos de un pedido de la app (por su código) para cobrarlo en caja. Vacío si no existe. */
    java.util.Optional<PedidoCobroSPI> datosCobro(String codigo);
    /** Cobros y reparto: los mismos datos que {@link #datosCobro(String)} pero por el id interno del pedido. */
    java.util.Optional<PedidoCobroSPI> datosCobroPorId(Long pedidoClienteId);
    /** Cobros: pedidos de la app que se pagan en caja: los de retiro y los de domicilio con transferencia, en
     *  curso (confirmados hasta enviados). Quien llama descarta los que ya tienen cobro. */
    List<PedidoCobroSPI> pedidosPorCobrar();
    /** Delivery: pedidos a DOMICILIO ya ENVIADOS para entrega, los que un repartidor puede tomar. */
    List<PedidoDomicilioSPI> pedidosDomicilioEnviados();

    /** Delivery (Fase 3): datos de entrega de un pedido por su id interno
     *  (el de {@code comercial.pedidos_clientes}, al que apunta
     *  {@code delivery.asignaciones.pedido_cliente_id}). Vacío si no existe. */
    java.util.Optional<PedidoDomicilioSPI> datosEntrega(Long pedidoClienteId);

    /** Delivery (Fase 2 — doble confirmación): resuelve el id interno del pedido
     *  a partir de su código VALIDANDO propiedad (debe ser del {@code clienteId}
     *  autenticado). Lanza {@code NotFoundException} si el código no existe o no
     *  pertenece al cliente (no se revela la existencia de códigos ajenos). Lo
     *  usa delivery para localizar la parada que el cliente va a confirmar. */
    Long pedidoClienteIdPropio(Long clienteId, String codigo);

    /** Delivery (Fase 2 — doble confirmación): provoca un aviso de estado del
     *  pedido del cliente (REUTILIZA el outbox -> STOMP ya existente, RF-43) para
     *  que el difusor empuje al cliente el snapshot actualizado cuando el
     *  repartidor confirma su llegada. No modifica el estado de preparación del
     *  pedido; solo dispara la notificación en la misma transacción. */
    void notificarEventoEntrega(Long pedidoClienteId);

    /** Comandas: forma de entrega ("RETIRAR" o "DOMICILIO") del pedido de la app con ese código;
     *  vacío si el código no es un pedido de la app (p. ej. es un pedido de salón). */
    java.util.Optional<String> metodoEntregaDe(String pedidoCodigo);

    /** Mostrador: marca entregado un pedido de RETIRAR que está LISTO (mesero o cocina). Idempotente;
     *  un domicilio se rechaza (lo entrega el repartidor). Avisa del cambio al cliente. */
    PedidoClienteSPI entregarEnMostrador(String codigo);

    /** Mostrador: pedidos de la app en ese estado y forma de entrega ("RETIRAR" o "DOMICILIO"),
     *  del más antiguo al más reciente. */
    List<PedidoMostradorSPI> pedidosParaMostrador(String estado, String entrega);
    /** Cocina o mesero envían para entrega un domicilio que está LISTO (LISTO -> ENVIADO). Idempotente; un
     *  retiro o un pedido que aún no está listo se rechaza. Avisa del cambio al cliente. */
    PedidoClienteSPI despachar(String codigo);
    /** El cliente consulta el PIN de entrega de su pedido a domicilio. Solo el dueño (404 si no es suyo) y solo
     *  mientras el pedido siga en curso. */
    PinEntregaSPI pinEntrega(Long clienteId, String codigo);
    /** Delivery: comprueba el PIN que tecleó el repartidor. Cuenta el intento fallido en una transacción propia
     *  (sobrevive aunque quien llama revierta) y bloquea al agotar los intentos. */
    VerificacionPin verificarPin(Long pedidoClienteId, String pin);
    /** Delivery: el repartidor entregó el domicilio (ENVIADO o LISTO -> ENTREGADO). Idempotente. Avisa al cliente. */
    void entregarPorRepartidor(Long pedidoClienteId);
    /** Cobros: el pedido ya está cobrado (en caja o contra entrega). Si además está entregado queda completado y
     *  se publica {@link PedidoClienteCompletado}. Idempotente. No cambia el estado del pedido. */
    void marcarCobrado(Long pedidoClienteId);

    /**
     * Marca como no cobrados los pedidos de la app confirmados antes del límite que siguen sin cobro; ya no podrán
     * cobrarse. Devuelve los pedidos marcados.
     */
    java.util.List<com.restaurante.shared.VentaNoCobrada> marcarNoCobrados(java.time.Instant antesDe);
    /** Delivery: el administrador restablece el PIN (nuevo PIN, intentos en cero). El PIN nuevo no se devuelve. */
    void restablecerPin(Long pedidoClienteId);
}

package com.restaurante.clientes.application;

import com.restaurante.catalogo.Catalogo;
import com.restaurante.catalogo.ExtraParaPedido;
import com.restaurante.catalogo.ProductoParaPedido;
import com.restaurante.clientes.CarritoClienteSPI;
import com.restaurante.clientes.ClientePerfilSPI;
import com.restaurante.clientes.Clientes;
import com.restaurante.clientes.EstadoCobroPedido;
import com.restaurante.clientes.PedidoCobroSPI;
import com.restaurante.clientes.CoberturaDomicilio;
import com.restaurante.clientes.DireccionClienteSPI;
import com.restaurante.clientes.MetodoPagoClienteSPI;
import com.restaurante.clientes.PedidoClienteCompletado;
import com.restaurante.clientes.PedidoClienteConfirmado;
import com.restaurante.clientes.PedidoClienteEventos;
import com.restaurante.clientes.PedidoClienteSPI;
import com.restaurante.clientes.PedidoMostradorSPI;
import com.restaurante.clientes.PinEntregaSPI;
import com.restaurante.clientes.VerificacionPin;
import com.restaurante.clientes.domain.Cliente;
import com.restaurante.clientes.domain.DireccionCliente;
import com.restaurante.clientes.domain.EstadoPedidoCliente;
import com.restaurante.clientes.domain.MetodoPagoCliente;
import com.restaurante.clientes.domain.PedidoCliente;
import com.restaurante.clientes.domain.PedidoClienteLinea;
import com.restaurante.clientes.domain.PedidoClienteLineaExtra;
import com.restaurante.clientes.domain.PedidoClienteTablet;
import com.restaurante.clientes.infrastructure.ClienteRepository;
import com.restaurante.clientes.infrastructure.ClientesDeliveryProperties;
import com.restaurante.clientes.infrastructure.DireccionClienteRepository;
import com.restaurante.clientes.infrastructure.MetodoPagoClienteRepository;
import com.restaurante.clientes.infrastructure.PedidoClienteRepository;
import com.restaurante.clientes.web.ConfirmarPedidoClienteRequest;
import com.restaurante.clientes.web.CrearPedidoClienteRequest;
import com.restaurante.clientes.web.NuevaDireccionClienteRequest;
import com.restaurante.shared.domain.Money;
import com.restaurante.shared.pagos.MetodosPagoHabilitados;
import com.restaurante.shared.domain.exception.BusinessRuleException;
import com.restaurante.shared.domain.exception.CoberturaDomicilioException;
import com.restaurante.shared.domain.exception.ConflictException;
import com.restaurante.shared.domain.exception.NotFoundException;
import com.restaurante.shared.outbox.EventoOutbox;
import com.restaurante.shared.outbox.OutboxRepository;
import com.restaurante.usuarios.ClienteAutoRegistrado;
import com.restaurante.usuarios.Usuarios;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.math.BigDecimal;
import java.util.Optional;
import java.util.Set;

@Service
@Transactional
public class ClientesService implements Clientes {

    private final PedidoClienteRepository pedidoRepository;
    private final ClienteRepository clienteRepository;
    private final DireccionClienteRepository direccionRepository;
    private final MetodoPagoClienteRepository metodoPagoRepository;
    private final Usuarios usuarios;
    private final Catalogo catalogo;
    private final ApplicationEventPublisher eventPublisher;
    private final OutboxRepository outboxRepository;
    private final ClientesDeliveryProperties deliveryProperties;
    private final RegistroIntentosPin registroIntentosPin;
    private final CoberturaDomicilio coberturaDomicilio;
    private final MetodosPagoHabilitados metodosPagoPedido;
    private final EstadoCobroPedido estadoCobro;

    public ClientesService(PedidoClienteRepository pedidoRepository,
                           ClienteRepository clienteRepository,
                           DireccionClienteRepository direccionRepository,
                           MetodoPagoClienteRepository metodoPagoRepository,
                           Usuarios usuarios,
                           Catalogo catalogo,
                           ApplicationEventPublisher eventPublisher,
                           OutboxRepository outboxRepository,
                           ClientesDeliveryProperties deliveryProperties,
                           RegistroIntentosPin registroIntentosPin,
                           CoberturaDomicilio coberturaDomicilio,
                           MetodosPagoHabilitados metodosPagoPedido,
                           // @Lazy: el módulo de cobros implementa esta interfaz y a su vez consulta a clientes.
                           @org.springframework.context.annotation.Lazy EstadoCobroPedido estadoCobro) {
        this.pedidoRepository = pedidoRepository;
        this.clienteRepository = clienteRepository;
        this.direccionRepository = direccionRepository;
        this.metodoPagoRepository = metodoPagoRepository;
        this.usuarios = usuarios;
        this.catalogo = catalogo;
        this.eventPublisher = eventPublisher;
        this.outboxRepository = outboxRepository;
        this.deliveryProperties = deliveryProperties;
        this.registroIntentosPin = registroIntentosPin;
        this.coberturaDomicilio = coberturaDomicilio;
        this.metodosPagoPedido = metodosPagoPedido;
        this.estadoCobro = estadoCobro;
    }

    /**
     * Un domicilio solo se atiende dentro de la zona que define el administrador. Sin radio configurado no hay
     * límite; con radio, el cliente debe haber marcado su ubicación en el mapa y estar dentro.
     */
    private void validarCobertura(BigDecimal lat, BigDecimal lng) {
        CoberturaDomicilio.EvaluacionCobertura evaluacion = coberturaDomicilio.evaluar(lat, lng);
        if (!evaluacion.available()) {
            throw new CoberturaDomicilioException(evaluacion.reason(), evaluacion.message());
        }
    }

    /** Recargo de domicilio configurado (app.delivery.recargo-domicilio). */
    private Money recargoDomicilio() {
        return Money.of(deliveryProperties.getRecargoDomicilio());
    }

    @Override
    @Transactional(readOnly = true)
    public CarritoClienteSPI carrito(Long clienteId) {
        List<PedidoCliente> borradores = pedidoRepository.findByClienteIdAndEstado(clienteId, EstadoPedidoCliente.BORRADOR);
        List<PedidoClienteSPI> spis = borradores.stream().map(this::toSPI).toList();
        java.math.BigDecimal total = spis.stream()
                .map(PedidoClienteSPI::total)
                .reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add);
        int totalItems = spis.stream().mapToInt(s -> s.lineas().size()).sum();
        return new CarritoClienteSPI(spis, Money.round(total), totalItems);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ProductoParaPedido> menu() {
        return catalogo.productosActivos();
    }

    @Override
    public PedidoClienteSPI crearPedido(Long clienteId, CrearPedidoClienteRequest request) {
        // Validar cliente existe
        Cliente cliente = clienteRepository.findById(clienteId)
                .orElseThrow(() -> new NotFoundException("Cliente no encontrado: " + clienteId));

        // Validar codigo único global
        if (pedidoRepository.existsByCodigo(request.codigo())) {
            // Si es reintento idempotente con misma clave, devolver existente
            Optional<PedidoCliente> existente = pedidoRepository.findByCodigo(request.codigo());
            if (existente.isPresent() && existente.get().getClienteId().equals(clienteId)
                    && existente.get().getIdempotencyKey().equals(request.idempotencyKey())) {
                return toSPI(existente.get());
            }
            throw new ConflictException("Ya existe un pedido con el código " + request.codigo());
        }

        // Idempotencia por (clienteId, idempotencyKey): si ya existe con misma clave, es reintento
        Optional<PedidoCliente> porClave = pedidoRepository.findByClienteIdAndIdempotencyKey(clienteId, request.idempotencyKey());
        if (porClave.isPresent()) {
            // Si el código es distinto pero la clave igual, es conflicto de idempotencia (mismo cliente, misma clave, código distinto)
            // Devolvemos el existente si el código coincide, sino conflicto
            if (!porClave.get().getCodigo().equals(request.codigo())) {
                throw new ConflictException("Ya existe un pedido con la clave de idempotencia " + request.idempotencyKey());
            }
            return toSPI(porClave.get());
        }

        String metodoPago = validarMetodoPago(request.metodoPago());
        String metodoEntrega = validarMetodoEntrega(request.metodoEntrega());

        if ("DOMICILIO".equals(metodoEntrega)) {
            // El repartidor solo cobra efectivo y la transferencia la verifica el cajero: otro método no lo cobraría nadie.
            if (!Set.of("EFECTIVO", "TRANSFERENCIA").contains(metodoPago)) {
                throw new BusinessRuleException("Un domicilio solo se puede pagar en efectivo o con transferencia");
            }
            if (request.direccionId() == null) {
                throw new BusinessRuleException("La dirección es obligatoria para domicilio");
            }
            DireccionCliente dir = direccionRepository.findById(request.direccionId())
                    .orElseThrow(() -> new NotFoundException("Dirección no encontrada"));
            if (!dir.getClienteId().equals(clienteId)) {
                throw new BusinessRuleException("La dirección no pertenece al cliente");
            }
            validarCobertura(dir.getLat(), dir.getLng());
        }

        if (request.items() == null || request.items().isEmpty()) {
            throw new BusinessRuleException("El pedido debe tener al menos un producto");
        }

        PedidoCliente pedido = new PedidoCliente(
                request.codigo(),
                clienteId,
                metodoPago,
                metodoEntrega,
                request.direccionId(),
                request.idempotencyKey());

        if ("DOMICILIO".equals(metodoEntrega) && request.direccionId() != null) {
            DireccionCliente dir = direccionRepository.findById(request.direccionId()).orElse(null);
            if (dir != null) {
                pedido.setDireccionSnapshot(dir.getDireccion(), dir.getReferencia(), dir.getObservaciones(),
                        dir.getLat(), dir.getLng());
            }
        }

        for (CrearPedidoClienteRequest.ItemRequest item : request.items()) {
            ProductoParaPedido producto = catalogo.productoParaPedido(item.productoId())
                    .orElseThrow(() -> new NotFoundException("Producto no encontrado: " + item.productoId()));
            if (!producto.activo()) {
                throw new BusinessRuleException("El producto '" + producto.nombre() + "' no está activo");
            }
            PedidoClienteLinea linea = new PedidoClienteLinea(
                    producto.id(),
                    producto.nombre(),
                    producto.precio(),
                    item.cantidad(),
                    item.observaciones());
            if (item.extraIds() != null) {
                for (Long extraId : item.extraIds()) {
                    ExtraParaPedido extra = catalogo.extraParaPedido(extraId)
                            .orElseThrow(() -> new NotFoundException("Extra no encontrado: " + extraId));
                    if (!extra.activo()) {
                        throw new BusinessRuleException("El extra '" + extra.nombre() + "' no está activo");
                    }
                    PedidoClienteLineaExtra lineaExtra = new PedidoClienteLineaExtra(extra.id(), extra.nombre(), extra.precio());
                    linea.agregarExtra(lineaExtra);
                }
            }
            pedido.agregarLinea(linea);
        }

        pedidoRepository.save(pedido);
        // Recargar con lineas para SPI
        PedidoCliente guardado = pedidoRepository.findByCodigoWithLineas(pedido.getCodigo())
                .orElse(pedido);
        return toSPI(guardado);
    }

    @Override
    public PedidoClienteSPI confirmar(Long clienteId, String codigo, ConfirmarPedidoClienteRequest request) {
        String clave = request.idempotencyKey();
        PedidoCliente pedido = pedidoRepository.findByCodigoWithLineas(codigo)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + codigo));
        protegerPedidoDe(clienteId, pedido);

        // Idempotencia: si no es BORRADOR, misma clave => 200, distinta => 409
        if (pedido.getEstado() != EstadoPedidoCliente.BORRADOR) {
            if (!pedido.getIdempotencyKey().equals(clave)) {
                throw new ConflictException("El pedido ya fue confirmado con otra clave (RF-41)");
            }
            return toSPI(pedido);
        }

        // Validar que la clave de confirmación coincide con la de creación (si se quiere estricto)
        if (!pedido.getIdempotencyKey().equals(clave)) {
            throw new ConflictException("La clave de confirmación no coincide con la del pedido (RF-41)");
        }

        if ("DOMICILIO".equals(pedido.getMetodoEntrega())) {
            // La zona pudo cambiar desde que se creó el borrador.
            validarCobertura(pedido.getLat(), pedido.getLng());
        }
        pedido.confirmar(clave, recargoDomicilio());
        pedidoRepository.save(pedido);
        publicarConfirmado(pedido);
        return toSPI(pedido);
    }

    @Override
    @Transactional(readOnly = true)
    public PedidoClienteTablet pedidoPorCodigo(String codigo) {
        PedidoCliente pedido = pedidoRepository.findByCodigoWithLineas(codigo)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + codigo));
        PedidoClienteTablet tablet = new PedidoClienteTablet(pedido.getId(), pedido.getCodigo(), pedido.getClienteId(), pedido.getIdempotencyKey());
        // Reconstruir líneas para tablet
        for (PedidoClienteLinea l : pedido.getLineas()) {
            List<Money> extrasPrecios = l.getExtras().stream().map(PedidoClienteLineaExtra::getPrecio).toList();
            tablet.agregarLinea(new com.restaurante.clientes.domain.LineaPedidoClienteTabletLinea(
                    l.getProductoId(), l.getNombre(), l.getPrecio(), l.getCantidad(), extrasPrecios, l.getObservaciones()));
        }
        // Sincronizar estado
        // No hay método para setear estado directamente; usamos transiciones según estado actual
        // Si el pedido ya está CONFIRMADO o más, confirmamos el tablet
        if (pedido.getEstado() != EstadoPedidoCliente.BORRADOR) {
            try { tablet.confirmar(pedido.getIdempotencyKey()); } catch (Exception ignored) {}
            if (pedido.getEstado() == EstadoPedidoCliente.EN_PREPARACION || pedido.getEstado() == EstadoPedidoCliente.LISTO
                    || pedido.getEstado() == EstadoPedidoCliente.ENVIADO || pedido.getEstado() == EstadoPedidoCliente.ENTREGADO) {
                try { tablet.marcarEnPreparacion(); } catch (Exception ignored) {}
            }
            if (pedido.getEstado() == EstadoPedidoCliente.LISTO || pedido.getEstado() == EstadoPedidoCliente.ENVIADO
                    || pedido.getEstado() == EstadoPedidoCliente.ENTREGADO) {
                try { tablet.marcarListo(); } catch (Exception ignored) {}
            }
        }
        return tablet;
    }

    @Override
    public PedidoClienteTablet confirmar(String codigo, Object idempotencyKey) {
        String clave = idempotencyKey == null ? null : idempotencyKey.toString();
        PedidoCliente pedido = pedidoRepository.findByCodigoWithLineas(codigo)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + codigo));
        if (pedido.getEstado() != EstadoPedidoCliente.BORRADOR) {
            if (clave == null || !pedido.getIdempotencyKey().equals(clave)) {
                throw new ConflictException("El pedido ya fue confirmado (RF-41)");
            }
            return pedidoPorCodigo(codigo);
        }
        if (!pedido.getIdempotencyKey().equals(clave)) {
            throw new ConflictException("Clave distinta (RF-41)");
        }
        if ("DOMICILIO".equals(pedido.getMetodoEntrega())) {
            validarCobertura(pedido.getLat(), pedido.getLng());
        }
        pedido.confirmar(clave, recargoDomicilio());
        pedidoRepository.save(pedido);
        publicarConfirmado(pedido);
        return pedidoPorCodigo(codigo);
    }

    @Override
    @Transactional(readOnly = true)
    public PedidoClienteSPI pedidoSPIporCodigo(Long clienteId, String codigo) {
        PedidoCliente pedido = pedidoRepository.findByCodigoWithLineas(codigo)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + codigo));
        protegerPedidoDe(clienteId, pedido);
        return toSPI(pedido);
    }

    @Transactional(readOnly = true)
    public List<PedidoClienteSPI> listarPedidosMonitor() {
        return pedidoRepository.findByEstadoNotOrderByCreadoAtDescIdDesc(EstadoPedidoCliente.BORRADOR)
                .stream().map(this::toSPI).toList();
    }

    @Transactional(readOnly = true)
    public PedidoClienteSPI obtenerPedidoMonitor(String codigo) {
        return pedidoRepository.findByCodigoWithLineas(codigo)
                .filter(pedido -> pedido.getEstado() != EstadoPedidoCliente.BORRADOR)
                .map(this::toSPI)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + codigo));
    }

    @Override
    public PedidoClienteSPI marcarEnPreparacion(String codigo) {
        PedidoCliente pedido = pedidoRepository.findByCodigoWithLineas(codigo)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + codigo));
        pedido.marcarEnPreparacion();
        pedidoRepository.save(pedido);
        notificarEstado(pedido);
        return toSPI(pedido);
    }

    @Override
    public PedidoClienteSPI marcarListo(String codigo) {
        PedidoCliente pedido = pedidoRepository.findByCodigoWithLineas(codigo)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + codigo));
        pedido.marcarListo();
        pedidoRepository.save(pedido);
        notificarEstado(pedido);
        return toSPI(pedido);
    }

    @Override
    @Transactional(readOnly = true)
    public org.springframework.data.domain.Page<PedidoClienteSPI> historial(Long clienteId,
                                                                            org.springframework.data.domain.Pageable pageable) {
        return pedidoRepository.historialPaginado(clienteId, pageable).map(this::toSPI);
    }

    @Override
    public DireccionClienteSPI nuevaDireccion(Long clienteId, NuevaDireccionClienteRequest request) {
        Cliente cliente = clienteRepository.findById(clienteId)
                .orElseThrow(() -> new NotFoundException("Cliente no encontrado: " + clienteId));
        DireccionCliente dir = new DireccionCliente(
                cliente.getId(),
                request.etiqueta(),
                request.direccion(),
                request.telefono(),
                request.observaciones(),
                request.referencia(),
                request.lat(),
                request.lng());
        direccionRepository.save(dir);
        return toSPI(dir);
    }

    /** RF-42: direcciones activas del cliente para elegir en el checkout. */
    @Override
    @Transactional(readOnly = true)
    public List<DireccionClienteSPI> direcciones(Long clienteId) {
        return direccionRepository.findByClienteIdAndActivaTrue(clienteId).stream()
                .map(this::toSPI)
                .toList();
    }

    /** RF-45: métodos de pago guardados del cliente. */
    @Override
    @Transactional(readOnly = true)
    public List<MetodoPagoClienteSPI> metodosPago(Long clienteId) {
        return metodoPagoRepository.findByClienteIdAndActivoTrue(clienteId).stream()
                .map(this::toSPI)
                .toList();
    }

    /** RF-45: guarda un método de pago (solo metadata no sensible). */
    @Override
    public MetodoPagoClienteSPI nuevoMetodoPago(Long clienteId, String tipo, String alias,
                                                String ultimos4, Boolean predeterminado) {
        Cliente cliente = clienteRepository.findById(clienteId)
                .orElseThrow(() -> new NotFoundException("Cliente no encontrado: " + clienteId));
        MetodoPagoCliente metodo = new MetodoPagoCliente(
                cliente.getId(), tipo, alias, ultimos4, predeterminado);
        metodoPagoRepository.save(metodo);
        return toSPI(metodo);
    }

    /** RF-45: desactiva un método de pago propio (comprobando propiedad). */
    @Override
    public void eliminarMetodoPago(Long clienteId, Long metodoId) {
        MetodoPagoCliente metodo = metodoPagoRepository.findByIdAndClienteId(metodoId, clienteId)
                .orElseThrow(() -> new NotFoundException("Método de pago no encontrado: " + metodoId));
        metodo.desactivar();
        metodoPagoRepository.save(metodo);
    }

    @Override
    @Transactional(readOnly = true)
    public ClientePerfilSPI perfil(Long clienteId) {
        Cliente cliente = clienteRepository.findById(clienteId)
                .orElseThrow(() -> new NotFoundException("Cliente no encontrado: " + clienteId));
        return new ClientePerfilSPI(
                cliente.getId(),
                cliente.getUsuarioId(),
                cliente.getNombre(),
                cliente.getCedula(),
                cliente.getTelefono());
    }

    @Override
    @Transactional
    public ClientePerfilSPI actualizarPerfil(Long clienteId, com.restaurante.clientes.ActualizarPerfilRequest request) {
        Cliente cliente = clienteRepository.findById(clienteId)
                .orElseThrow(() -> new NotFoundException("Cliente no encontrado: " + clienteId));

        if (request.celular() != null && !request.celular().isBlank()) {
            cliente.cambiarTelefono(request.celular());
        }

        if (request.correo() != null && !request.correo().isBlank()) {
            var usuario = usuarios.porId(cliente.getUsuarioId())
                    .orElseThrow(() -> new NotFoundException("Usuario no encontrado"));
            if (!usuario.username().equalsIgnoreCase(request.correo().trim())) {
                usuarios.cambiarCorreo(cliente.getUsuarioId(), request.correo());
            }
        }

        return new ClientePerfilSPI(
                cliente.getId(),
                cliente.getUsuarioId(),
                cliente.getNombre(),
                cliente.getCedula(),
                cliente.getTelefono());
    }

    /**
     * Materializa el perfil del cliente con la cédula y el celular reales
     * capturados en el auto-registro (RF-45). Se ejecuta en la MISMA
     * transacción del registro: si la cédula o el celular ya están en uso, se
     * lanza conflicto y el registro completo se revierte.
     */
    @EventListener
    public void alRegistrarCliente(ClienteAutoRegistrado evento) {
        if (clienteRepository.findByUsuarioId(evento.usuarioId()).isPresent()) {
            return;
        }
        if (clienteRepository.findByCedula(evento.cedula()).isPresent()) {
            throw new ConflictException("La cédula ya está registrada");
        }
        // Teléfono OPCIONAL: el UNIQUE solo aplica a los clientes que registran
        // uno. Con telefono nulo no se comprueba duplicidad (PostgreSQL admite
        // múltiples NULL) ni se guarda un placeholder.
        if (evento.celular() != null && clienteRepository.findByTelefono(evento.celular()).isPresent()) {
            throw new ConflictException("El celular ya está registrado");
        }
        clienteRepository.save(new Cliente(
                evento.usuarioId(), evento.cedula(), evento.celular(), evento.nombre()));
    }

    /**
     * Resuelve (o crea) el cliente del usuario autenticado (RF-42). La fila
     * del usuario se bloquea en escritura para todo el ciclo comprobar-crear:
     * sin el lock, dos peticiones concurrentes del mismo usuario pasan a la
     * vez el "no existe cliente", ambas insertan y una revienta con violación
     * de la clave única {@code usuario_id} (error interno en el checkout).
     */
    @Override
    @Transactional
    public Long resolverClienteId(String username) {
        var usuario = usuarios.porUsernameBloqueado(username)
                .orElseThrow(() -> new NotFoundException("Usuario no encontrado: " + username));
        Long usuarioId = usuario.id();
        Optional<Cliente> opt = clienteRepository.findByUsuarioId(usuarioId);
        if (opt.isPresent()) {
            return opt.get().getId();
        }
        Cliente nuevo = new Cliente(usuarioId, cedulaLibre(usuarioId), telefonoLibre(), usuario.nombre());
        Cliente guardado = clienteRepository.saveAndFlush(nuevo);
        Long id = guardado.getId();
        if (id == null) {
            // Fallback: recargar por usuarioId
            return clienteRepository.findByUsuarioId(usuarioId)
                    .orElseThrow(() -> new IllegalStateException("No se pudo crear cliente para " + username))
                    .getId();
        }
        return id;
    }

    @Override
    @Transactional(readOnly = true)
    public List<com.restaurante.clientes.PedidoDomicilioSPI> pedidosDomicilioListos() {
        List<PedidoCliente> asignables = new java.util.ArrayList<>(pedidoRepository
                .findByMetodoEntregaAndEstadoOrderByIdAsc("DOMICILIO", EstadoPedidoCliente.LISTO));
        asignables.addAll(pedidoRepository
                .findByMetodoEntregaAndEstadoOrderByIdAsc("DOMICILIO", EstadoPedidoCliente.ENVIADO));
        asignables.sort(java.util.Comparator.comparing(PedidoCliente::getId));
        return asignables.stream().map(this::toDomicilioSPI).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<com.restaurante.clientes.PedidoDomicilioSPI> pedidosDomicilioEnviados() {
        return pedidoRepository
                .findByMetodoEntregaAndEstadoOrderByIdAsc("DOMICILIO", EstadoPedidoCliente.ENVIADO)
                .stream()
                .map(this::toDomicilioSPI)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<com.restaurante.clientes.PedidoDomicilioSPI> datosEntrega(Long pedidoClienteId) {
        if (pedidoClienteId == null) {
            return Optional.empty();
        }
        return pedidoRepository.findById(pedidoClienteId).map(this::toDomicilioSPI);
    }

    @Override
    public PedidoClienteSPI entregarEnMostrador(String codigo) {
        PedidoCliente pedido = pedidoRepository.findByCodigoWithLineas(codigo)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + codigo));
        boolean yaEntregado = pedido.getEstado() == EstadoPedidoCliente.ENTREGADO;
        if (!yaEntregado && "RETIRAR".equals(pedido.getMetodoEntrega()) && !estadoCobro.estaPagado(pedido.getId())) {
            throw new BusinessRuleException("El pedido aún no está pagado: cóbralo en caja antes de entregarlo");
        }
        boolean completado = pedido.entregarEnMostrador(Instant.now());
        pedidoRepository.save(pedido);
        publicarSiCompletado(pedido, completado);
        if (!yaEntregado) {
            notificarEstado(pedido);
        }
        return toSPI(pedido);
    }

    @Override
    public PedidoClienteSPI despachar(String codigo) {
        PedidoCliente pedido = pedidoRepository.findByCodigoWithLineas(codigo)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + codigo));
        boolean yaEnviado = pedido.getEstado() == EstadoPedidoCliente.ENVIADO;
        if (!yaEnviado && "DOMICILIO".equals(pedido.getMetodoEntrega())
                && "TRANSFERENCIA".equals(pedido.getMetodoPago()) && !estadoCobro.estaPagado(pedido.getId())) {
            throw new BusinessRuleException(
                    "La transferencia aún no está verificada en caja: el cajero debe cobrarla antes de enviar el pedido");
        }
        pedido.despachar();
        pedidoRepository.save(pedido);
        if (!yaEnviado) {
            notificarEstado(pedido);
        }
        return toSPI(pedido);
    }

    @Override
    @Transactional(readOnly = true)
    public java.util.Optional<PedidoCobroSPI> datosCobro(String codigo) {
        return pedidoRepository.findByCodigoWithLineas(codigo).map(this::aCobro);
    }

    @Override
    @Transactional(readOnly = true)
    public java.util.Optional<PedidoCobroSPI> datosCobroPorId(Long pedidoClienteId) {
        return pedidoClienteId == null ? java.util.Optional.empty() : pedidoRepository.findById(pedidoClienteId).map(this::aCobro);
    }

    @Override
    @Transactional(readOnly = true)
    public List<PedidoCobroSPI> pedidosPorCobrar() {
        return pedidoRepository.findPorCobrar(List.of(EstadoPedidoCliente.CONFIRMADO, EstadoPedidoCliente.EN_PREPARACION,
                        EstadoPedidoCliente.LISTO, EstadoPedidoCliente.ENVIADO))
                .stream().map(this::aCobro).toList();
    }

    private PedidoCobroSPI aCobro(PedidoCliente p) {
        String nombre = clienteRepository.findById(p.getClienteId()).map(Cliente::getNombre).orElse(null);
        return new PedidoCobroSPI(p.getId(), p.getCodigo(), p.getEstado().name(), p.getMetodoEntrega(), p.getMetodoPago(),
                toSPI(p).total(), nombre, p.getCreadoAt(), p.getNoCobradoAt());
    }

    @Override
    @Transactional(readOnly = true)
    public PinEntregaSPI pinEntrega(Long clienteId, String codigo) {
        PedidoCliente pedido = pedidoRepository.findByCodigo(codigo)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + codigo));
        protegerPedidoDe(clienteId, pedido);
        boolean enCurso = pedido.getEstado() == EstadoPedidoCliente.CONFIRMADO
                || pedido.getEstado() == EstadoPedidoCliente.EN_PREPARACION
                || pedido.getEstado() == EstadoPedidoCliente.LISTO
                || pedido.getEstado() == EstadoPedidoCliente.ENVIADO;
        if (!"DOMICILIO".equals(pedido.getMetodoEntrega()) || pedido.getPinEntrega() == null || !enCurso) {
            throw new NotFoundException("El pedido no tiene un PIN de entrega vigente");
        }
        return new PinEntregaSPI(pedido.getPinEntrega(), pedido.pinBloqueado());
    }

    /**
     * SUPPORTS: no abre una transacción solo para delegar. La comprobación abre la suya (REQUIRES_NEW) en
     * {@link RegistroIntentosPin}; así una llamada directa usa una sola conexión del pool.
     */
    @Override
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.SUPPORTS)
    public VerificacionPin verificarPin(Long pedidoClienteId, String pin) {
        return registroIntentosPin.verificar(pedidoClienteId, pin);
    }

    @Override
    public void entregarPorRepartidor(Long pedidoClienteId) {
        PedidoCliente pedido = pedidoRepository.findById(pedidoClienteId)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + pedidoClienteId));
        boolean yaEntregado = pedido.getEstado() == EstadoPedidoCliente.ENTREGADO;
        boolean completado = pedido.entregarPorRepartidor(Instant.now());
        pedidoRepository.save(pedido);
        publicarSiCompletado(pedido, completado);
        if (!yaEntregado) {
            notificarEstado(pedido);
        }
    }

    @Override
    public void marcarCobrado(Long pedidoClienteId) {
        PedidoCliente pedido = pedidoRepository.findById(pedidoClienteId)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + pedidoClienteId));
        boolean completado = pedido.marcarCobrado(Instant.now());
        pedidoRepository.save(pedido);
        publicarSiCompletado(pedido, completado);
    }

    @Override
    public List<com.restaurante.shared.VentaNoCobrada> marcarNoCobrados(Instant antesDe) {
        Instant ahora = Instant.now();
        List<com.restaurante.shared.VentaNoCobrada> marcados = new java.util.ArrayList<>();
        for (PedidoCliente pedido : pedidoRepository.findSinCobrarCreadosAntesDe(antesDe)) {
            if (pedido.marcarNoCobrado(ahora)) {
                marcados.add(new com.restaurante.shared.VentaNoCobrada("APP", pedido.getCodigo(),
                        toSPI(pedido).total(), pedido.getCreadoAt(), null));
            }
        }
        return marcados;
    }

    /** Publica el evento una sola vez: solo cuando esta operación fue la que completó el pedido. */
    private void publicarSiCompletado(PedidoCliente pedido, boolean completado) {
        if (completado) {
            eventPublisher.publishEvent(new PedidoClienteCompletado(
                    pedido.getId(), pedido.getCodigo(), pedido.getCompletadoAt()));
        }
    }

    @Override
    public void restablecerPin(Long pedidoClienteId) {
        PedidoCliente pedido = pedidoRepository.findById(pedidoClienteId)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + pedidoClienteId));
        pedido.restablecerPin();
        pedidoRepository.save(pedido);
        notificarEstado(pedido);
    }

    @Override
    @Transactional(readOnly = true)
    public List<PedidoMostradorSPI> pedidosParaMostrador(String estado, String entrega) {
        EstadoPedidoCliente estadoPedido;
        try {
            estadoPedido = EstadoPedidoCliente.valueOf(estado == null ? "" : estado.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new BusinessRuleException("Estado no soportado: " + estado);
        }
        String metodoEntrega = validarMetodoEntrega(entrega);
        return pedidoRepository.findByMetodoEntregaAndEstadoOrderByIdAsc(metodoEntrega, estadoPedido).stream()
                .map(pedido -> new PedidoMostradorSPI(
                        pedido.getCodigo(),
                        pedido.getEstado().name(),
                        pedido.getMetodoEntrega(),
                        clienteRepository.findById(pedido.getClienteId()).map(Cliente::getNombre).orElse(null),
                        estadoCobro.estaPagado(pedido.getId()),
                        pedido.getLineas().stream()
                                .map(l -> new PedidoMostradorSPI.LineaMostrador(l.getNombre(), l.getCantidad()))
                                .toList()))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<String> metodoEntregaDe(String pedidoCodigo) {
        return pedidoRepository.findByCodigo(pedidoCodigo).map(PedidoCliente::getMetodoEntrega);
    }

    @Override
    @Transactional(readOnly = true)
    public Long pedidoClienteIdPropio(Long clienteId, String codigo) {
        PedidoCliente pedido = pedidoRepository.findByCodigo(codigo)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + codigo));
        protegerPedidoDe(clienteId, pedido);
        return pedido.getId();
    }

    @Override
    public void notificarEventoEntrega(Long pedidoClienteId) {
        PedidoCliente pedido = pedidoRepository.findById(pedidoClienteId)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + pedidoClienteId));
        // Reutiliza el canal RF-43 (outbox -> STOMP): el difusor empujará el
        // snapshot actualizado al tópico del pedido. No toca el estado del pedido.
        notificarEstado(pedido);
    }

    private com.restaurante.clientes.PedidoDomicilioSPI toDomicilioSPI(PedidoCliente p) {
        String clienteNombre = clienteRepository.findById(p.getClienteId())
                .map(Cliente::getNombre)
                .orElse(null);
        String direccionTexto = p.getDireccionTexto();
        String telefono = null;
        String referencia = p.getReferencia();
        BigDecimal lat = p.getLat();
        BigDecimal lng = p.getLng();
        if (direccionTexto == null && p.getDireccionId() != null) {
            DireccionCliente dir = direccionRepository.findById(p.getDireccionId()).orElse(null);
            if (dir != null) {
                direccionTexto = dir.getDireccion();
                telefono = dir.getTelefono();
                referencia = dir.getReferencia();
                lat = dir.getLat();
                lng = dir.getLng();
            }
        }
        if (direccionTexto == null) {
            direccionTexto = "Domicilio";
        }
        return new com.restaurante.clientes.PedidoDomicilioSPI(
                p.getId(),
                p.getCodigo(),
                p.getEstado().name(),
                p.getMetodoEntrega(),
                clienteNombre,
                p.getDireccionId(),
                direccionTexto,
                telefono,
                referencia,
                lat,
                lng);
    }

    /** Cédula única con el usuario como prefijo. Si se agota el espacio de
     *  sufijos se falla en voz alta en vez de insertar una cédula repetida. */
    private String cedulaLibre(Long usuarioId) {
        for (int intento = 0; intento < 100; intento++) {
            String cedula = "C" + usuarioId + "-" + aleatorio(4);
            if (clienteRepository.findByCedula(cedula).isEmpty()) {
                return cedula;
            }
        }
        throw new IllegalStateException("No se pudo generar una cédula única para el usuario " + usuarioId);
    }

    private String telefonoLibre() {
        for (int intento = 0; intento < 100; intento++) {
            String telefono = "09" + aleatorio(8);
            if (clienteRepository.findByTelefono(telefono).isEmpty()) {
                return telefono;
            }
        }
        throw new IllegalStateException("No se pudo generar un teléfono único para un cliente nuevo");
    }

    private static String aleatorio(int largo) {
        return java.util.UUID.randomUUID().toString().replace("-", "").substring(0, largo);
    }

    /** A-01: un pedido solo es operable por su propietario. 404 (no 403) para
     *  no revelar la existencia de códigos ajenos. */
    private void protegerPedidoDe(Long clienteId, PedidoCliente pedido) {
        if (!pedido.getClienteId().equals(clienteId)) {
            throw new NotFoundException("Pedido no encontrado: " + pedido.getCodigo());
        }
    }

    /**
     * Publica el evento en la MISMA transacción de la confirmación: las comandas
     * y su outbox se guardan junto con ella (RNF-17). El área se resuelve del
     * catálogo al confirmar, igual que en el flujo presencial.
     */
    private void publicarConfirmado(PedidoCliente pedido) {
        List<PedidoClienteConfirmado.LineaConfirmada> lineas = pedido.getLineas().stream()
                .map(l -> {
                    ProductoParaPedido producto =
                            catalogo.productoParaPedido(l.getProductoId()).orElse(null);
                    return new PedidoClienteConfirmado.LineaConfirmada(
                            l.getProductoId(),
                            l.getNombre(),
                            l.getCantidad(),
                            l.getExtras().stream().map(e -> e.getNombre()).toList(),
                            l.getObservaciones(),
                            producto == null ? null : producto.areaId(),
                            producto == null ? null : producto.areaNombre());
                })
                .toList();
        eventPublisher.publishEvent(new PedidoClienteConfirmado(pedido.getCodigo(), lineas));
        notificarEstado(pedido);
    }

    /** Escribe el aviso de cambio de estado en el outbox (tabla V4, misma
     *  transacción, RNF-17); el difusor lo consune y lo entrega por STOMP
     *  "al menos una vez" (RF-43). */
    private void notificarEstado(PedidoCliente pedido) {
        outboxRepository.save(new EventoOutbox(
                PedidoClienteEventos.TIPO_ESTADO,
                pedido.getCodigo(),
                pedido.getCodigo(),
                null, null, null,
                PedidoClienteEventos.EVENTO_ESTADO));
    }

    /** Vista congelada para difundir por STOMP (RF-43). En el mismo módulo,
     *  usado por {@code DifusorEstadoPedidoCliente}. */
    @Transactional(readOnly = true)
    public PedidoClienteSPI estadoParaDifusion(String codigo) {
        PedidoCliente pedido = pedidoRepository.findByCodigoWithLineas(codigo)
                .orElseThrow(() -> new NotFoundException("Pedido no encontrado: " + codigo));
        return toSPI(pedido);
    }

    private PedidoClienteSPI toSPI(PedidoCliente p) {
        // Necesitamos lineas con extras; si no están cargadas, las buscamos
        var lineas = p.getLineas();
        List<PedidoClienteSPI.LineaSPI> lineasSPI = lineas.stream().map(l -> {
            Money subtotal = l.subtotal();
            List<PedidoClienteSPI.LineaSPI.ExtraSPI> extrasSPI = l.getExtras().stream()
                    .map(e -> new PedidoClienteSPI.LineaSPI.ExtraSPI(e.getExtraId(), e.getNombre(), e.getPrecio().getAmount()))
                    .toList();
            return new PedidoClienteSPI.LineaSPI(
                    l.getProductoId(),
                    l.getNombre(),
                    l.getPrecio().getAmount(),
                    l.getCantidad(),
                    subtotal.getAmount(),
                    extrasSPI);
        }).toList();

        Money subtotal = lineas.stream()
                .map(PedidoClienteLinea::subtotal)
                .reduce(Money.ZERO, Money::add);

        // El costo de entrega definitivo se CONGELA al confirmar. Mientras el
        // pedido está en BORRADOR aún no hay valor congelado: se proyecta el
        // recargo configurado para DOMICILIO para que el checkout muestre el
        // desglose correcto antes de confirmar.
        Money costoEntrega;
        if (p.getEstado() == EstadoPedidoCliente.BORRADOR) {
            costoEntrega = "DOMICILIO".equals(p.getMetodoEntrega()) ? recargoDomicilio() : Money.ZERO;
        } else {
            costoEntrega = p.getCostoEntrega();
        }
        Money total = subtotal.add(costoEntrega);

        return new PedidoClienteSPI(
                p.getCodigo(),
                p.getEstado().name(),
                p.getMetodoPago(),
                p.getMetodoEntrega(),
                subtotal.getAmount(),
                costoEntrega.getAmount(),
                total.getAmount(),
                lineasSPI,
                p.getCreadoAt(),
                p.getActualizadoAt(),
                p.getVersion() == null ? 0 : p.getVersion(),
                p.getCompletadoAt(),
                p.getNoCobradoAt());
    }

    private DireccionClienteSPI toSPI(DireccionCliente d) {
        return new DireccionClienteSPI(
                d.getId(),
                d.getClienteId(),
                d.getEtiqueta(),
                d.getDireccion(),
                d.getTelefono(),
                d.getObservaciones(),
                d.getReferencia(),
                d.getLat(),
                d.getLng(),
                d.getActiva(),
                d.getCreadoAt());
    }

    private MetodoPagoClienteSPI toSPI(MetodoPagoCliente m) {
        return new MetodoPagoClienteSPI(
                m.getId(),
                m.getClienteId(),
                m.getTipo(),
                m.getAlias(),
                m.getUltimos4(),
                Boolean.TRUE.equals(m.getPredeterminado()),
                m.getCreadoAt());
    }

    private String validarMetodoPago(String mp) {
        if (mp == null) throw new BusinessRuleException("Método de pago obligatorio");
        String up = mp.trim().toUpperCase();
        if (!Set.of("EFECTIVO", "TARJETA", "TRANSFERENCIA").contains(up)) {
            throw new BusinessRuleException("Método de pago no soportado: " + mp);
        }
        if (!metodosPagoPedido.estaHabilitado(up)) {
            throw new BusinessRuleException("El método de pago " + up + " aún no está disponible. Elige: "
                    + String.join(", ", metodosPagoPedido.nombres()));
        }
        return up;
    }

    private String validarMetodoEntrega(String me) {
        if (me == null) throw new BusinessRuleException("Método de entrega obligatorio");
        String up = me.trim().toUpperCase();
        if (!Set.of("RETIRAR", "DOMICILIO").contains(up)) {
            throw new BusinessRuleException("Método de entrega no soportado: " + me);
        }
        return up;
    }
}

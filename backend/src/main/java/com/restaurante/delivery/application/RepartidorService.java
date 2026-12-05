package com.restaurante.delivery.application;

import com.restaurante.auditoria.Auditoria;
import com.restaurante.delivery.domain.EstadoAsignacion;
import com.restaurante.delivery.domain.EstadoRepartidor;
import com.restaurante.delivery.domain.Repartidor;
import com.restaurante.delivery.infrastructure.AsignacionRepository;
import com.restaurante.delivery.infrastructure.RepartidorRepository;
import com.restaurante.shared.domain.exception.BusinessRuleException;
import com.restaurante.usuarios.RepartidorCreadoPorAdministrador;
import com.restaurante.usuarios.RepartidorAutoRegistrado;
import com.restaurante.usuarios.Usuarios;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.context.event.EventListener;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Map;

/**
 * Gestión del estado operativo de los repartidores, SEPARADO del rol DELIVERY
 * (que vive en seguridad). El rol dice quién PUEDE ser repartidor; esta capa
 * decide si HOY opera (PENDIENTE/HABILITADO/SUSPENDIDO).
 *
 * <p>El administrador habilita o suspende repartidores; el repartidor solo
 * opera cuando está HABILITADO. El método {@link #repartidorHabilitadoDelUsuarioActual()}
 * es la base del guard operativo que las fases siguientes (5/9) usarán para
 * asegurar que (a) el usuario es un repartidor habilitado y (b) opera sobre lo
 * suyo.
 */
@Service
@Transactional
public class RepartidorService {

    private static final String ROL_DELIVERY = "DELIVERY";
    private static final String CATEGORIA_AUDITORIA = "DELIVERY";

    /** Estados de una asignaci?n que dejan al repartidor con una entrega en curso. */
    private static final List<EstadoAsignacion> ESTADOS_EN_CURSO =
            List.of(EstadoAsignacion.ASIGNADA, EstadoAsignacion.EN_RUTA);

    private final RepartidorRepository repartidores;
    private final AsignacionRepository asignaciones;
    private final Usuarios usuarios;
    private final Auditoria auditoria;
    private final ObjectMapper objectMapper;

    public RepartidorService(RepartidorRepository repartidores, AsignacionRepository asignaciones,
                             Usuarios usuarios, Auditoria auditoria, ObjectMapper objectMapper) {
        this.repartidores = repartidores;
        this.asignaciones = asignaciones;
        this.usuarios = usuarios;
        this.auditoria = auditoria;
        this.objectMapper = objectMapper;
    }

    /**
     * Habilita a un repartidor. Si no existía el registro operativo, lo crea
     * (nace PENDIENTE y pasa a HABILITADO). Solo sobre usuarios con rol
     * DELIVERY: si el usuario no es DELIVERY -> 422.
     */
    public RepartidorResumen habilitar(Long usuarioId, String actorAdmin) {
        validarEsDelivery(usuarioId);
        Repartidor repartidor = repartidores.findByUsuarioId(usuarioId)
                .orElseGet(() -> repartidores.save(new Repartidor(usuarioId)));
        repartidor.habilitar(actorAdmin);
        repartidores.save(repartidor);
        auditoria.registrar("REPARTIDOR_HABILITADO", "REPARTIDOR",
                String.valueOf(repartidor.getId()),
                json(Map.of("usuarioId", String.valueOf(usuarioId))), CATEGORIA_AUDITORIA);
        return resumen(repartidor);
    }

    /**
     * El administrador creó una cuenta de repartidor: crearla ya es la autorización, así que nace HABILITADO
     * (la cuenta no puede quedarse esperando una aprobación aparte). Corre en la misma transacción que la alta.
     */
    @EventListener
    public void alCrearRepartidor(RepartidorCreadoPorAdministrador evento) {
        Repartidor repartidor = repartidores.findByUsuarioId(evento.usuarioId())
                .orElseGet(() -> new Repartidor(evento.usuarioId()));
        if (!repartidor.estaHabilitado()) {
            repartidor.habilitar(evento.actor());
        }
        repartidores.save(repartidor);
        auditoria.registrar("REPARTIDOR_HABILITADO", "REPARTIDOR",
                String.valueOf(repartidor.getId()),
                json(Map.of("usuarioId", String.valueOf(evento.usuarioId()))), CATEGORIA_AUDITORIA);
    }

    /**
     * Auto-registro desde la app: crea perfil pendiente (sin habilitaci?n operativa).
     */
    @EventListener
    public void alAutoRegistrarRepartidor(RepartidorAutoRegistrado evento) {
        if (repartidores.findByUsuarioId(evento.usuarioId()).isPresent()) {
            return;
        }
        repartidores.save(new Repartidor(evento.usuarioId()));
    }

    /**
     * Suspende a un repartidor HABILITADO, dejándolo fuera de ruta sin
     * borrarlo.
     */
    public RepartidorResumen suspender(Long usuarioId, String actorAdmin) {
        Repartidor repartidor = repartidores.findByUsuarioId(usuarioId)
                .orElseThrow(() -> new BusinessRuleException(
                        "El usuario no es un repartidor registrado"));
        long enCurso = asignaciones.countByRepartidorIdAndEstadoIn(repartidor.getId(), ESTADOS_EN_CURSO);
        if (enCurso > 0) {
            throw new BusinessRuleException("El repartidor tiene " + enCurso
                    + " entregas activas: reasígnalas o termínalas antes de suspenderlo");
        }
        repartidor.suspender();
        repartidores.save(repartidor);
        auditoria.registrar("REPARTIDOR_SUSPENDIDO", "REPARTIDOR",
                String.valueOf(repartidor.getId()),
                json(Map.of("usuarioId", String.valueOf(usuarioId))), CATEGORIA_AUDITORIA);
        return resumen(repartidor);
    }

    /**
     * Cuentas DELIVERY y cualquier usuario con perfil de repartidor existente o permisos efectivos de reparto:
     * los que ya tienen registro operativo con su estado y los elegibles sin perfil como PENDIENTE.
     */
    @Transactional(readOnly = true)
    public List<RepartidorResumen> listarRepartidores() {
        Map<Long, Repartidor> porUsuario = new java.util.LinkedHashMap<>();
        repartidores.findAllByOrderByIdAsc().forEach(r -> porUsuario.put(r.getUsuarioId(), r));
        java.util.List<RepartidorResumen> resultado = new java.util.ArrayList<>();
        java.util.Set<Long> vistos = new java.util.HashSet<>();
        for (Usuarios.UsuarioResumen u : usuarios.listarPorRol(ROL_DELIVERY)) {
            Repartidor r = porUsuario.get(u.id());
            resultado.add(r == null ? RepartidorResumen.pendiente(u) : RepartidorResumen.de(r, u));
            vistos.add(u.id());
        }
        for (Usuarios.UsuarioResumen u : usuarios.listarConPermiso("delivery:mis-entregas")) {
            if (vistos.contains(u.id())) continue;
            String rol = u.rolCodigo();
            if ("CLIENTE".equals(rol) || "ADMIN".equals(rol) || "IMPRESION".equals(rol)) continue;
            Repartidor r = porUsuario.get(u.id());
            resultado.add(r == null ? RepartidorResumen.pendiente(u) : RepartidorResumen.de(r, u));
            vistos.add(u.id());
        }
        for (Repartidor r : repartidores.findAllByOrderByIdAsc()) {
            if (vistos.contains(r.getUsuarioId())) continue;
            resultado.add(RepartidorResumen.de(r, usuarios.porId(r.getUsuarioId()).orElse(null)));
        }
        return resultado;
    }

    @Transactional(readOnly = true)
    public List<RepartidorResumen> listarHabilitados() {
        return repartidores.findByEstadoOrderByIdAsc(EstadoRepartidor.HABILITADO).stream()
                .map(this::resumen)
                .toList();
    }

    private RepartidorResumen resumen(Repartidor repartidor) {
        return RepartidorResumen.de(repartidor, usuarios.porId(repartidor.getUsuarioId()).orElse(null));
    }

    /**
     * Guard operativo reutilizable por las fases siguientes: devuelve el
     * repartidor del usuario autenticado y falla con estados de negocio distinguibles.
     */
    @Transactional(readOnly = true)
    public Repartidor repartidorHabilitadoDelUsuarioActual() {
        Long usuarioId = usuarioActualId();
        Usuarios.UsuarioResumen usuario = usuarios.porId(usuarioId)
                .orElseThrow(() -> new AccessDeniedException("Usuario autenticado desconocido"));
        if (!usuario.activo()) {
            throw new BusinessRuleException("Tu cuenta de usuario est? inactiva");
        }
        if (!usuarios.tienePermiso(usuarioId, "delivery:mis-entregas")) {
            throw new BusinessRuleException("No tienes permisos de reparto");
        }
        Repartidor repartidor = repartidores.findByUsuarioId(usuarioId)
                .orElseThrow(() -> new BusinessRuleException(
                        "Tu perfil de repartidor a?n no est? configurado"));
        if (!repartidor.estaHabilitado()) {
            // El m?vil distingue "suspendido" por esta palabra para mostrar el aviso correcto.
            throw new BusinessRuleException(repartidor.getEstado() == EstadoRepartidor.SUSPENDIDO
                    ? "El repartidor no est? habilitado para operar: su cuenta est? suspendida"
                    : "El repartidor no est? habilitado para operar");
        }
        return repartidor;
    }

    private void validarEsDelivery(Long usuarioId) {
        Usuarios.UsuarioResumen usuario = usuarios.porId(usuarioId)
                .orElseThrow(() -> new BusinessRuleException(
                        "El usuario no existe"));
        if (!usuario.activo()) {
            throw new BusinessRuleException("El usuario está inactivo y no puede habilitarse como repartidor");
        }
        String rol = usuario.rolCodigo();
        if ("CLIENTE".equals(rol) || "ADMIN".equals(rol) || "IMPRESION".equals(rol)) {
            throw new BusinessRuleException(
                    "Solo usuarios con funciones de reparto pueden habilitarse como repartidor");
        }
        if (!usuarios.tienePermiso(usuarioId, "delivery:mis-entregas")) {
            throw new BusinessRuleException(
                    "El usuario no tiene permisos efectivos de reparto");
        }
    }

    private String json(Map<String, String> detalle) {
        try {
            return objectMapper.writeValueAsString(detalle);
        } catch (Exception e) {
            return "{\"detalle\":\"no serializable\"}";
        }
    }

    private Long usuarioActualId() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || auth.getName() == null) {
            throw new AccessDeniedException("No autenticado");
        }
        return usuarios.porUsername(auth.getName())
                .orElseThrow(() -> new AccessDeniedException("Usuario autenticado desconocido"))
                .id();
    }
}

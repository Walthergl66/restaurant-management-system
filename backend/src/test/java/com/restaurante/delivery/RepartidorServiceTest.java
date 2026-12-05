package com.restaurante.delivery;

import com.restaurante.auditoria.Auditoria;
import com.restaurante.delivery.application.RepartidorResumen;
import com.restaurante.delivery.application.RepartidorService;
import com.restaurante.delivery.domain.EstadoAsignacion;
import com.restaurante.delivery.domain.EstadoRepartidor;
import com.restaurante.delivery.domain.Repartidor;
import com.restaurante.delivery.infrastructure.AsignacionRepository;
import com.restaurante.delivery.infrastructure.RepartidorRepository;
import com.restaurante.shared.domain.exception.BusinessRuleException;
import com.restaurante.usuarios.RepartidorAutoRegistrado;
import com.restaurante.usuarios.RepartidorCreadoPorAdministrador;
import com.restaurante.usuarios.Usuarios;
import com.restaurante.usuarios.Usuarios.UsuarioResumen;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Reglas de RepartidorService: listado, habilitaci?n, permisos efectivos y alta. */
class RepartidorServiceTest {

    private RepartidorRepository repartidores;
    private AsignacionRepository asignaciones;
    private Usuarios usuarios;
    private RepartidorService servicio;

    @BeforeEach
    void preparar() {
        repartidores = mock(RepartidorRepository.class);
        asignaciones = mock(AsignacionRepository.class);
        usuarios = mock(Usuarios.class);
        servicio = new RepartidorService(repartidores, asignaciones, usuarios, mock(Auditoria.class), new ObjectMapper());
        when(repartidores.save(any(Repartidor.class))).thenAnswer(i -> i.getArgument(0));
        when(usuarios.listarConPermiso("delivery:mis-entregas")).thenReturn(List.of());
    }

    private UsuarioResumen usuario(long id, String rol, boolean activo) {
        return new UsuarioResumen(id, rol.toLowerCase() + "@x.com", "Nombre " + id, "099", rol, activo);
    }

    @Test
    void listarIncluyeLasCuentasDeliverySinRegistroOperativoComoPendientes() {
        Repartidor habilitado = new Repartidor(1L);
        habilitado.habilitar("admin");
        when(usuarios.listarPorRol("DELIVERY")).thenReturn(List.of(
                usuario(1, "DELIVERY", true),
                usuario(2, "DELIVERY", true)));
        when(repartidores.findAllByOrderByIdAsc()).thenReturn(List.of(habilitado));

        List<RepartidorResumen> lista = servicio.listarRepartidores();

        assertThat(lista).hasSize(2);
        assertThat(lista.get(0).usuarioId()).isEqualTo(1L);
        assertThat(lista.get(0).estado()).isEqualTo(EstadoRepartidor.HABILITADO);
        assertThat(lista.get(1).usuarioId()).isEqualTo(2L);
        assertThat(lista.get(1).estado()).isEqualTo(EstadoRepartidor.PENDIENTE);
        assertThat(lista.get(1).id()).isNull();
    }

    @Test
    void listarIncluyeEmpleadoConPermisoRepartoSinPerfil() {
        when(usuarios.listarPorRol("DELIVERY")).thenReturn(List.of());
        when(repartidores.findAllByOrderByIdAsc()).thenReturn(List.of());
        when(usuarios.listarConPermiso("delivery:mis-entregas")).thenReturn(List.of(usuario(5, "MESERO", true)));

        List<RepartidorResumen> lista = servicio.listarRepartidores();

        assertThat(lista).hasSize(1);
        assertThat(lista.get(0).usuarioId()).isEqualTo(5L);
        assertThat(lista.get(0).estado()).isEqualTo(EstadoRepartidor.PENDIENTE);
    }

    @Test
    void habilitarMeseroConPermisoRepartoCreaPerfil() {
        when(usuarios.porId(5L)).thenReturn(Optional.of(usuario(5, "MESERO", true)));
        when(usuarios.tienePermiso(5L, "delivery:mis-entregas")).thenReturn(true);
        when(repartidores.findByUsuarioId(5L)).thenReturn(Optional.empty());
        when(usuarios.porId(5L)).thenReturn(Optional.of(usuario(5, "MESERO", true)));

        RepartidorResumen r = servicio.habilitar(5L, "admin");

        assertThat(r.estado()).isEqualTo(EstadoRepartidor.HABILITADO);
        verify(repartidores, org.mockito.Mockito.atLeastOnce()).save(any(Repartidor.class));
    }

    @Test
    void rechazaMeseroSinPermisoReparto() {
        when(usuarios.porId(5L)).thenReturn(Optional.of(usuario(5, "MESERO", true)));
        when(usuarios.tienePermiso(5L, "delivery:mis-entregas")).thenReturn(false);

        assertThatThrownBy(() -> servicio.habilitar(5L, "admin"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("permisos efectivos de reparto");
    }

    @Test
    void rechazaClienteNormal() {
        when(usuarios.porId(5L)).thenReturn(Optional.of(usuario(5, "CLIENTE", true)));

        assertThatThrownBy(() -> servicio.habilitar(5L, "admin"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("funciones de reparto");
    }

    @Test
    void rechazaUsuarioInactivo() {
        when(usuarios.porId(5L)).thenReturn(Optional.of(usuario(5, "DELIVERY", false)));

        assertThatThrownBy(() -> servicio.habilitar(5L, "admin"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("inactivo");
    }

    @Test
    void reactivarRepartidorExistenteNoDuplicaPerfil() {
        Repartidor existente = new Repartidor(7L);
        existente.habilitar("admin");
        existente.suspender();
        when(usuarios.porId(7L)).thenReturn(Optional.of(usuario(7, "DELIVERY", true)));
        when(usuarios.tienePermiso(7L, "delivery:mis-entregas")).thenReturn(true);
        when(repartidores.findByUsuarioId(7L)).thenReturn(Optional.of(existente));

        RepartidorResumen r = servicio.habilitar(7L, "admin");

        assertThat(r.estado()).isEqualTo(EstadoRepartidor.HABILITADO);
        verify(repartidores).save(existente);
    }

    @Test
    void autorregistroCreaPerfilPendienteSinHabilitar() {
        when(repartidores.findByUsuarioId(9L)).thenReturn(Optional.empty());

        servicio.alAutoRegistrarRepartidor(new RepartidorAutoRegistrado(9L));

        org.mockito.ArgumentCaptor<Repartidor> guardado = org.mockito.ArgumentCaptor.forClass(Repartidor.class);
        verify(repartidores).save(guardado.capture());
        Repartidor r = guardado.getValue();
        assertThat(r.getUsuarioId()).isEqualTo(9L);
        assertThat(r.getEstado()).isEqualTo(EstadoRepartidor.PENDIENTE);
        assertThat(r.estaHabilitado()).isFalse();
    }

    @Test
    void suspenderSeRechazaSiElRepartidorTieneEntregasActivas() {
        Repartidor r = new Repartidor(7L);
        r.habilitar("admin");
        when(repartidores.findByUsuarioId(7L)).thenReturn(Optional.of(r));
        when(asignaciones.countByRepartidorIdAndEstadoIn(any(), anyCollection())).thenReturn(2L);

        assertThatThrownBy(() -> servicio.suspender(7L, "admin"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("entregas activas");
        assertThat(r.getEstado()).isEqualTo(EstadoRepartidor.HABILITADO);
        verify(repartidores, never()).save(any());
    }

    @Test
    void suspenderFuncionaSinEntregasActivas() {
        Repartidor r = new Repartidor(7L);
        r.habilitar("admin");
        when(repartidores.findByUsuarioId(7L)).thenReturn(Optional.of(r));
        when(asignaciones.countByRepartidorIdAndEstadoIn(any(), anyCollection())).thenReturn(0L);
        when(usuarios.porId(anyLong())).thenReturn(Optional.empty());

        assertThat(servicio.suspender(7L, "admin").estado()).isEqualTo(EstadoRepartidor.SUSPENDIDO);
        verify(asignaciones).countByRepartidorIdAndEstadoIn(any(), eq(
                List.of(EstadoAsignacion.ASIGNADA, EstadoAsignacion.EN_RUTA)));
    }

    @Test
    void laCuentaCreadaPorElAdministradorNaceHabilitada() {
        when(repartidores.findByUsuarioId(9L)).thenReturn(Optional.empty());

        servicio.alCrearRepartidor(new RepartidorCreadoPorAdministrador(9L, "admin"));

        org.mockito.ArgumentCaptor<Repartidor> guardado = org.mockito.ArgumentCaptor.forClass(Repartidor.class);
        verify(repartidores, org.mockito.Mockito.atLeastOnce()).save(guardado.capture());
        Repartidor r = guardado.getValue();
        assertThat(r.getUsuarioId()).isEqualTo(9L);
        assertThat(r.getEstado()).isEqualTo(EstadoRepartidor.HABILITADO);
        assertThat(r.getHabilitadoPor()).isEqualTo("admin");
    }
}

package com.restaurante.usuarios;

import com.restaurante.auditoria.Auditoria;
import com.restaurante.shared.domain.exception.BusinessRuleException;
import com.restaurante.usuarios.application.AuthService;
import com.restaurante.usuarios.application.RefreshTokenFamiliaRevoker;
import com.restaurante.usuarios.application.UsuarioService;
import com.restaurante.usuarios.domain.Rol;
import com.restaurante.usuarios.domain.Usuario;
import com.restaurante.usuarios.infrastructure.*;
import com.restaurante.usuarios.infrastructure.security.JwtProperties;
import com.restaurante.usuarios.infrastructure.security.JwtService;
import com.restaurante.usuarios.web.dto.CrearUsuarioRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.crypto.password.PasswordEncoder;
import tools.jackson.databind.ObjectMapper;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** El administrador crea las cuentas de repartidor (sin auto-registro). */
class RepartidorAltaAdministradorTest {

    private UsuarioRepository usuarioRepository;
    private RolRepository rolRepository;
    private ApplicationEventPublisher eventos;
    private UsuarioService servicio;
    private Rol rolDelivery;

    @BeforeEach
    void preparar() {
        usuarioRepository = mock(UsuarioRepository.class);
        rolRepository = mock(RolRepository.class);
        eventos = mock(ApplicationEventPublisher.class);
        PasswordEncoder codificador = mock(PasswordEncoder.class);
        when(codificador.encode(any())).thenReturn("hash");
        servicio = new UsuarioService(usuarioRepository, rolRepository, mock(CategoriaRolRepository.class),
                mock(PermisoRepository.class), mock(RefreshTokenRepository.class), codificador, eventos,
                mock(Auditoria.class), new ObjectMapper());
        rolDelivery = mock(Rol.class);
        when(rolDelivery.getCodigo()).thenReturn("DELIVERY");
        when(rolDelivery.isActivo()).thenReturn(true);
        when(rolDelivery.isAsignablePorAdmin()).thenReturn(true);
        when(rolRepository.findByCodigo("DELIVERY")).thenReturn(Optional.of(rolDelivery));
        when(usuarioRepository.save(any(Usuario.class))).thenAnswer(i -> i.getArgument(0));
    }

    @Test
    void crearRepartidorExigeCelular() {
        var sinCelular = new CrearUsuarioRequest("ana@x.com", "Ana", "clave123", "DELIVERY", null, null);

        assertThatThrownBy(() -> servicio.crear(sinCelular))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("celular");
        verify(usuarioRepository, never()).save(any());
    }

    @Test
    void crearRepartidorGuardaElCelularYAvisaParaHabilitarlo() {
        var respuesta = servicio.crear(new CrearUsuarioRequest("ana@x.com", "Ana", "clave123", "DELIVERY", "0991111111", null));

        assertThat(respuesta.celular()).isEqualTo("0991111111");
        assertThat(respuesta.rol()).isEqualTo("DELIVERY");
        verify(eventos).publishEvent(any(RepartidorCreadoPorAdministrador.class));
    }

    @Test
    void solicitarRecuperacionNoEnviaCorreoParaOtrosRoles() {
        when(rolDelivery.getCodigo()).thenReturn("MESERO");
        Usuario empleado = new Usuario("ana@x.com", "hash", "Ana", rolDelivery);
        when(usuarioRepository.findBloqueadoPorUsername("ana@x.com")).thenReturn(Optional.of(empleado));
        RecuperacionPasswordRepository recuperaciones = mock(RecuperacionPasswordRepository.class);
        ApplicationEventPublisher publicador = mock(ApplicationEventPublisher.class);
        AuthService auth = new AuthService(usuarioRepository, mock(RefreshTokenRepository.class), recuperaciones,
                mock(VerificacionEmailRepository.class), publicador, mock(RefreshTokenFamiliaRevoker.class), servicio,
                mock(PasswordEncoder.class), mock(JwtService.class), mock(JwtProperties.class));

        auth.solicitarRecuperacion("ana@x.com");

        verify(recuperaciones, never()).save(any());
        verify(publicador, never()).publishEvent(any(Object.class));
    }
}

package com.restaurante.comandas.application;

import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Lo que se guarda como rol de quien reimprime (auditoria.reimpresiones_comanda.rol_solicitante, VARCHAR(100)).
 * Antes se guardaban TODAS las autoridades (permisos + rol) y con un administrador superaban los 100
 * caracteres: la BD rechazaba el insert y Reimprimir respondía 409.
 */
class RolSolicitanteReimpresionTest {

    private static UsernamePasswordAuthenticationToken usuarioCon(List<String> autoridades) {
        return new UsernamePasswordAuthenticationToken("ana", null,
                autoridades.stream().map(SimpleGrantedAuthority::new).toList());
    }

    @Test
    void conMuchosPermisosGuardaSoloElRolYCabeEnLaColumna() {
        List<String> autoridades = new ArrayList<>();
        for (int i = 0; i < 40; i++) autoridades.add("modulo" + i + ":permiso-largo-" + i);
        autoridades.add("ROLE_ADMIN");

        String rol = ComandaService.rolSolicitante(usuarioCon(autoridades));

        assertEquals("ADMIN", rol);
    }

    @Test
    void conVariosRolesLosUneOrdenados() {
        assertEquals("CAJERO,MESERO",
                ComandaService.rolSolicitante(usuarioCon(List.of("pedidos:crear", "ROLE_MESERO", "ROLE_CAJERO"))));
    }

    @Test
    void nuncaSuperaLos100CaracteresDeLaColumna() {
        List<String> roles = new ArrayList<>();
        for (int i = 0; i < 30; i++) roles.add("ROLE_ROL_MUY_LARGO_NUMERO_" + i);

        String rol = ComandaService.rolSolicitante(usuarioCon(roles));

        assertTrue(rol.length() <= 100, "longitud " + rol.length());
    }

    @Test
    void sinAutenticacionOSinRolDevuelveNull() {
        assertNull(ComandaService.rolSolicitante(null));
        assertNull(ComandaService.rolSolicitante(usuarioCon(List.of("pedidos:crear"))));
    }
}

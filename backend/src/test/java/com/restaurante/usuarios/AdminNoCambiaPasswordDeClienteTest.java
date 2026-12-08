package com.restaurante.usuarios;

import com.restaurante.AbstractIntegracionApi;
import com.restaurante.SoporteRegistro;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import com.restaurante.usuarios.infrastructure.UsuarioRepository;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** El administrador puede bloquear o eliminar a un cliente, pero no cambiarle la contraseña. */
class AdminNoCambiaPasswordDeClienteTest extends AbstractIntegracionApi {

    @MockitoBean
    private EmisorCorreo emisorCorreo;

    @Autowired
    private UsuarioRepository repositorio;

    @Test
    void cambiarPasswordDeClienteSeRechaza() throws Exception {
        long semilla = System.nanoTime();
        String username = SoporteRegistro.correo(semilla);
        mockMvc.perform(post("/api/v1/auth/registro").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"%s","nombre":"Cliente Panel","cedula":"%s","celular":"%s","password":"Clave#123"}
                                """.formatted(username, SoporteRegistro.cedula(semilla), SoporteRegistro.celular(semilla))))
                .andExpect(status().isCreated());
        long id = repositorio.findByUsername(username).orElseThrow().getId();

        mockMvc.perform(patch("/api/v1/usuarios/{id}/password", id)
                        .header("Authorization", "Bearer " + tokenAdmin())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nuevaPassword\":\"Nueva#12345\"}"))
                .andExpect(status().isUnprocessableContent());

        // Bloquear (desactivar) sí está permitido.
        mockMvc.perform(patch("/api/v1/usuarios/{id}/estado", id)
                        .header("Authorization", "Bearer " + tokenAdmin())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"activo\":false}"))
                .andExpect(status().isOk());
    }
}

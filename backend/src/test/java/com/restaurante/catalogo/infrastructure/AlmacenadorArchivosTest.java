package com.restaurante.catalogo.infrastructure;

import com.restaurante.shared.domain.exception.BusinessRuleException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.ExpectedCount.never;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class AlmacenadorArchivosTest {

    private static final String SUBIDA = "http://100.80.9.18/upload";
    private static final String PUBLICA = "http://100.80.9.18/media";
    private static final String BASIC = "Basic " + Base64.getEncoder().encodeToString("maykel:clave".getBytes());

    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer servidor = MockRestServiceServer.bindTo(builder).build();
    private final AlmacenadorArchivos almacenador =
            new AlmacenadorArchivos(builder.build(), SUBIDA + "/", PUBLICA + "/", "maykel", "clave");

    @Test
    void subeConPutAutenticadoYDevuelveLaUrlPublicaCodificada() {
        servidor.expect(method(HttpMethod.PUT))
                .andExpect(request -> assertThat(request.getURI().toString())
                        .matches(SUBIDA + "/productos/[0-9a-f-]{36}-Hamburguesa%20doble\\.jpg"))
                .andExpect(header("Authorization", BASIC))
                .andExpect(header("Content-Type", "image/jpeg"))
                .andExpect(content().bytes(new byte[]{1, 2, 3}))
                .andRespond(withStatus(HttpStatus.CREATED));

        String url = almacenador.guardar(
                new MockMultipartFile("archivo", "Hamburguesa doble.jpg", "image/jpeg", new byte[]{1, 2, 3}), "productos");

        servidor.verify();
        assertThat(url).startsWith(PUBLICA + "/productos/").endsWith("-Hamburguesa%20doble.jpg");
    }

    @Test
    void dosSubidasDelMismoNombreNoColisionan() {
        servidor.expect(method(HttpMethod.PUT)).andRespond(withSuccess());
        servidor.expect(method(HttpMethod.PUT)).andRespond(withSuccess());
        MockMultipartFile foto = new MockMultipartFile("archivo", "a.png", "image/png", new byte[]{1});

        assertThat(almacenador.guardar(foto, "productos")).isNotEqualTo(almacenador.guardar(foto, "productos"));
    }

    @Test
    void rechazaTiposYTamanosInvalidosSinTocarElServidor() {
        servidor.expect(never(), method(HttpMethod.PUT));

        assertThatThrownBy(() -> almacenador.guardar(
                new MockMultipartFile("archivo", "a.pdf", "application/pdf", new byte[]{1}), "productos"))
                .isInstanceOf(BusinessRuleException.class).hasMessageContaining("imágenes o videos");
        assertThatThrownBy(() -> almacenador.guardar(
                new MockMultipartFile("archivo", "a.png", "image/png", new byte[0]), "productos"))
                .isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> almacenador.guardar(null, "productos"))
                .isInstanceOf(BusinessRuleException.class);
        servidor.verify();
    }

    @Test
    void siElServidorFallaResponde422SinFiltrarDetallesInternos() {
        servidor.expect(method(HttpMethod.PUT)).andRespond(withServerError());

        assertThatThrownBy(() -> almacenador.guardar(
                new MockMultipartFile("archivo", "a.png", "image/png", new byte[]{1}), "productos"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessage("No se pudo subir el archivo 'a.png'");
    }

    @Test
    void sinConfiguracionNoSubeArchivosPeroElBackendArranca() {
        AlmacenadorArchivos sinConfigurar = new AlmacenadorArchivos("", "", "", "");

        assertThatThrownBy(() -> sinConfigurar.guardar(
                new MockMultipartFile("archivo", "a.png", "image/png", new byte[]{1}), "productos"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessage("El almacenamiento de archivos no está configurado");
        assertThat(sinConfigurar.eliminar(PUBLICA + "/productos/x.png")).isFalse();
    }

    @Test
    void eliminaConDeleteAutenticadoElArchivoDeEsteServidor() {
        servidor.expect(requestTo(SUBIDA + "/productos/uuid-Hamburguesa%20doble.jpg"))
                .andExpect(method(HttpMethod.DELETE))
                .andExpect(header("Authorization", BASIC))
                .andRespond(withStatus(HttpStatus.NO_CONTENT));

        assertThat(almacenador.eliminar(PUBLICA + "/productos/uuid-Hamburguesa%20doble.jpg")).isTrue();
        servidor.verify();
    }

    @Test
    void noTocaArchivosDeOtrosServidoresNiUrlsExternasNiRutasSospechosas() {
        servidor.expect(never(), method(HttpMethod.DELETE));

        assertThat(almacenador.eliminar("http://192.168.100.77/media/productos/viejo.jpg")).isFalse();
        assertThat(almacenador.eliminar("https://imagenes.estacion-burger.food/productos/x.jpg")).isFalse();
        assertThat(almacenador.eliminar("http://100.80.9.18/media.evil.com/productos/x.jpg")).isFalse();
        assertThat(almacenador.eliminar(PUBLICA + "/../secreto")).isFalse();
        assertThat(almacenador.eliminar(PUBLICA + "/productos/%2E%2E/secreto")).isFalse();
        assertThat(almacenador.eliminar(PUBLICA + "/")).isFalse();
        assertThat(almacenador.eliminar(null)).isFalse();
        servidor.verify();
    }

    @Test
    void siElBorradoFallaNoPropagaElErrorYaQueSoloQuedaUnArchivoHuerfano() {
        servidor.expect(method(HttpMethod.DELETE)).andRespond(withServerError());

        assertThat(almacenador.eliminar(PUBLICA + "/productos/x.png")).isFalse();
    }

    @Test
    void conElClienteRealFallaControladamenteSiNoHayConexion() {
        AlmacenadorArchivos real = new AlmacenadorArchivos("http://127.0.0.1:1/upload", PUBLICA, "u", "c");

        assertThatThrownBy(() -> real.guardar(
                new MockMultipartFile("archivo", "a.png", "image/png", new byte[]{1}), "productos"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessage("No se pudo subir el archivo 'a.png'");
        assertThat(real.eliminar(PUBLICA + "/productos/x.png")).isFalse();
    }
}

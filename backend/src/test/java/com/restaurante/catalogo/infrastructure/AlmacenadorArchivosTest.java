package com.restaurante.catalogo.infrastructure;

import com.restaurante.shared.domain.exception.BusinessRuleException;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockMultipartFile;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AlmacenadorArchivosTest {

    private static final String PUBLICA = "https://imagenes.estacion-burger.food";

    private final S3Client s3 = mock(S3Client.class);
    private final AlmacenadorArchivos almacenador = new AlmacenadorArchivos(s3, "estacion-burger-media", PUBLICA + "/");

    @Test
    void guardaEnElBucketConNombreUnicoYDevuelveLaUrlPublicaCodificada() {
        MockMultipartFile foto = new MockMultipartFile("archivo", "Hamburguesa doble.jpg", "image/jpeg", new byte[]{1, 2, 3});

        String url = almacenador.guardar(foto, "productos");

        ArgumentCaptor<PutObjectRequest> peticion = ArgumentCaptor.forClass(PutObjectRequest.class);
        verify(s3).putObject(peticion.capture(), any(RequestBody.class));
        assertThat(peticion.getValue().bucket()).isEqualTo("estacion-burger-media");
        assertThat(peticion.getValue().contentType()).isEqualTo("image/jpeg");
        assertThat(peticion.getValue().key()).matches("productos/[0-9a-f-]{36}-Hamburguesa doble\\.jpg");
        assertThat(url).startsWith(PUBLICA + "/productos/").endsWith("-Hamburguesa%20doble.jpg");
    }

    @Test
    void dosSubidasDelMismoNombreNoColisionan() {
        MockMultipartFile foto = new MockMultipartFile("archivo", "a.png", "image/png", new byte[]{1});

        assertThat(almacenador.guardar(foto, "productos")).isNotEqualTo(almacenador.guardar(foto, "productos"));
    }

    @Test
    void rechazaTiposYTamanosInvalidosSinTocarR2() {
        assertThatThrownBy(() -> almacenador.guardar(
                new MockMultipartFile("archivo", "a.pdf", "application/pdf", new byte[]{1}), "productos"))
                .isInstanceOf(BusinessRuleException.class).hasMessageContaining("imágenes o videos");
        assertThatThrownBy(() -> almacenador.guardar(
                new MockMultipartFile("archivo", "a.png", "image/png", new byte[0]), "productos"))
                .isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> almacenador.guardar(null, "productos"))
                .isInstanceOf(BusinessRuleException.class);
        verify(s3, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
    }

    @Test
    void siR2FallaResponde422SinFiltrarDetallesInternos() {
        when(s3.putObject(any(PutObjectRequest.class), any(RequestBody.class)))
                .thenThrow(new RuntimeException("https://cuenta.r2.cloudflarestorage.com credenciales"));

        assertThatThrownBy(() -> almacenador.guardar(
                new MockMultipartFile("archivo", "a.png", "image/png", new byte[]{1}), "productos"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessage("No se pudo subir el archivo 'a.png'");
    }

    @Test
    void sinConfigurarR2NoSubeArchivosPeroElBackendArranca() {
        AlmacenadorArchivos sinR2 = new AlmacenadorArchivos("", "", "", "", "");

        assertThatThrownBy(() -> sinR2.guardar(
                new MockMultipartFile("archivo", "a.png", "image/png", new byte[]{1}), "productos"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessage("El almacenamiento de archivos no está configurado");
        assertThat(sinR2.eliminar(PUBLICA + "/productos/x.png")).isFalse();
    }

    @Test
    void eliminaElObjetoCuyaUrlEsDelBucketDecodificandoLaClave() {
        boolean enviado = almacenador.eliminar(PUBLICA + "/productos/uuid-Hamburguesa%20doble.jpg");

        ArgumentCaptor<DeleteObjectRequest> peticion = ArgumentCaptor.forClass(DeleteObjectRequest.class);
        verify(s3).deleteObject(peticion.capture());
        assertThat(enviado).isTrue();
        assertThat(peticion.getValue().bucket()).isEqualTo("estacion-burger-media");
        assertThat(peticion.getValue().key()).isEqualTo("productos/uuid-Hamburguesa doble.jpg");
    }

    @Test
    void noTocaArchivosDeLaVmAnteriorNiUrlsExternasNiRutasSospechosas() {
        assertThat(almacenador.eliminar("http://192.168.100.77/media/productos/viejo.jpg")).isFalse();
        assertThat(almacenador.eliminar("https://otro-dominio.com/productos/x.jpg")).isFalse();
        assertThat(almacenador.eliminar("https://imagenes.estacion-burger.food.evil.com/productos/x.jpg")).isFalse();
        assertThat(almacenador.eliminar(PUBLICA + "/../secreto")).isFalse();
        assertThat(almacenador.eliminar(PUBLICA + "/productos/%2E%2E/secreto")).isFalse();
        assertThat(almacenador.eliminar(PUBLICA + "/")).isFalse();
        assertThat(almacenador.eliminar(null)).isFalse();
        verify(s3, never()).deleteObject(any(DeleteObjectRequest.class));
    }

    @Test
    void siElBorradoFallaNoPropagaElErrorYaQueSoloQuedaUnObjetoHuerfano() {
        when(s3.deleteObject(any(DeleteObjectRequest.class))).thenThrow(new RuntimeException("timeout"));

        assertThat(almacenador.eliminar(PUBLICA + "/productos/x.png")).isFalse();
    }

    @Test
    void construyeElClienteR2RealYFallaControladamenteSiNoHayConexion() {
        AlmacenadorArchivos real = new AlmacenadorArchivos(
                "http://127.0.0.1:1", "estacion-burger-media", "id", "secreto", PUBLICA);

        assertThatThrownBy(() -> real.guardar(
                new MockMultipartFile("archivo", "a.png", "image/png", new byte[]{1}), "productos"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessage("No se pudo subir el archivo 'a.png'");
        assertThat(real.eliminar(PUBLICA + "/productos/x.png")).isFalse();
    }
}

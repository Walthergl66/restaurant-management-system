package com.restaurante.catalogo.infrastructure;

import com.restaurante.shared.domain.exception.BusinessRuleException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.util.UriComponentsBuilder;
import org.springframework.web.util.UriUtils;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.checksums.RequestChecksumCalculation;
import software.amazon.awssdk.core.checksums.ResponseChecksumValidation;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

/**
 * Guarda archivos (fotos y videos de productos) en Cloudflare R2 mediante su API compatible con S3
 * (AWS SDK for Java v2). La URL pública devuelta es la que se guarda en {@code producto.imagenUrl}:
 * el navegador la descarga directamente del dominio público del bucket, sin pasar por el backend.
 * <p>
 * El cliente se crea la primera vez que se usa, así que el backend arranca aunque R2 no esté
 * configurado (entornos locales y pruebas); en ese caso, subir un archivo responde con un error de negocio.
 */
@Component
public class AlmacenadorArchivos {

    private static final Logger log = LoggerFactory.getLogger(AlmacenadorArchivos.class);
    private static final long MAX_TAMANIO_BYTES = 50L * 1024 * 1024; // 50 MB

    private final String endpoint;
    private final String bucket;
    private final String accessKeyId;
    private final String secretAccessKey;
    private final String publicUrl;
    private volatile S3Client cliente;

    @org.springframework.beans.factory.annotation.Autowired
    public AlmacenadorArchivos(@Value("${app.media.r2.endpoint:}") String endpoint,
                               @Value("${app.media.r2.bucket:}") String bucket,
                               @Value("${app.media.r2.access-key-id:}") String accessKeyId,
                               @Value("${app.media.r2.secret-access-key:}") String secretAccessKey,
                               @Value("${app.media.public-url:}") String publicUrl) {
        this.endpoint = endpoint.trim();
        this.bucket = bucket.trim();
        this.accessKeyId = accessKeyId.trim();
        this.secretAccessKey = secretAccessKey.trim();
        this.publicUrl = quitarBarraFinal(publicUrl.trim());
    }

    /** Para pruebas: cliente S3 ya construido. */
    AlmacenadorArchivos(S3Client cliente, String bucket, String publicUrl) {
        this("", bucket, "", "", publicUrl);
        this.cliente = cliente;
    }

    /**
     * Sube el archivo al bucket y devuelve la URL pública.
     *
     * @param archivo archivo a subir (se valida tipo y tamaño aquí)
     * @param carpeta prefijo del objeto dentro del bucket (ej. "productos")
     * @return URL pública del archivo (ej. https://imagenes.estacion-burger.food/productos/abc.jpg)
     */
    public String guardar(MultipartFile archivo, String carpeta) {
        validar(archivo);
        exigirConfiguracion();

        String nombreArchivo = UUID.randomUUID() + "-" + nombreSeguro(archivo.getOriginalFilename());
        String clave = carpeta + "/" + nombreArchivo;

        try {
            cliente().putObject(PutObjectRequest.builder()
                            .bucket(bucket)
                            .key(clave)
                            .contentType(archivo.getContentType())
                            .build(),
                    RequestBody.fromBytes(archivo.getBytes()));
        } catch (Exception e) {
            log.error("No se pudo subir '{}' a R2", clave, e);
            throw new BusinessRuleException("No se pudo subir el archivo '" + archivo.getOriginalFilename() + "'");
        }
        return construirUrlArchivo(carpeta, nombreArchivo);
    }

    /**
     * Elimina del bucket el archivo al que apunta {@code url}, solo si es una URL pública de este bucket.
     * Las URLs históricas (VM anterior, URLs externas) se ignoran: siguen vigentes hasta migrarse.
     * Un fallo al borrar no se propaga: deja un objeto huérfano en el bucket, no un dato inconsistente.
     *
     * @return true si se envió la orden de borrado
     */
    public boolean eliminar(String url) {
        String clave = claveDe(url);
        if (clave == null || !configurado()) {
            return false;
        }
        try {
            cliente().deleteObject(DeleteObjectRequest.builder().bucket(bucket).key(clave).build());
            return true;
        } catch (Exception e) {
            log.warn("No se pudo eliminar '{}' de R2: {}", clave, e.getMessage());
            return false;
        }
    }

    /** Clave del objeto si {@code url} pertenece al dominio público de R2; si no, null. */
    String claveDe(String url) {
        if (url == null || publicUrl.isEmpty() || !url.startsWith(publicUrl + "/")) {
            return null;
        }
        String ruta = url.substring(publicUrl.length() + 1);
        int corte = ruta.indexOf('?');
        if (corte >= 0) {
            ruta = ruta.substring(0, corte);
        }
        String clave = UriUtils.decode(ruta, StandardCharsets.UTF_8);
        if (clave.isBlank() || clave.contains("..") || clave.startsWith("/")) {
            return null;
        }
        return clave;
    }

    private boolean configurado() {
        return cliente != null || (!endpoint.isEmpty() && !bucket.isEmpty() && !accessKeyId.isEmpty()
                && !secretAccessKey.isEmpty());
    }

    private void exigirConfiguracion() {
        if (!configurado() || publicUrl.isEmpty()) {
            throw new BusinessRuleException("El almacenamiento de archivos no está configurado");
        }
    }

    private S3Client cliente() {
        S3Client actual = cliente;
        if (actual == null) {
            synchronized (this) {
                actual = cliente;
                if (actual == null) {
                    actual = construirCliente();
                    cliente = actual;
                }
            }
        }
        return actual;
    }

    /** Configuración recomendada por la documentación de Cloudflare R2 para el SDK de AWS v2. */
    private S3Client construirCliente() {
        return S3Client.builder()
                .endpointOverride(URI.create(endpoint))
                .region(Region.of("auto"))
                .credentialsProvider(StaticCredentialsProvider.create(
                        AwsBasicCredentials.create(accessKeyId, secretAccessKey)))
                .serviceConfiguration(S3Configuration.builder()
                        .pathStyleAccessEnabled(true)
                        .chunkedEncodingEnabled(false)
                        .build())
                // Las versiones recientes del SDK añaden sumas de verificación que R2 no necesita.
                .requestChecksumCalculation(RequestChecksumCalculation.WHEN_REQUIRED)
                .responseChecksumValidation(ResponseChecksumValidation.WHEN_REQUIRED)
                .build();
    }

    private String construirUrlArchivo(String carpeta, String nombreArchivo) {
        return UriComponentsBuilder.fromUriString(publicUrl)
                .pathSegment(carpeta, nombreArchivo)
                .build()
                .encode(StandardCharsets.UTF_8)
                .toUriString();
    }

    private static String quitarBarraFinal(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }

    private String nombreSeguro(String nombreOriginal) {
        if (nombreOriginal == null || nombreOriginal.isBlank()) {
            return "archivo";
        }
        String nombreBase = nombreOriginal.replace('\\', '/');
        nombreBase = nombreBase.substring(nombreBase.lastIndexOf('/') + 1).trim();
        if (nombreBase.isBlank()) {
            return "archivo";
        }
        return nombreBase.replaceAll("[\\p{Cntrl}]", "_");
    }

    private void validar(MultipartFile archivo) {
        if (archivo == null || archivo.isEmpty()) {
            throw new BusinessRuleException("No hay archivo para subir");
        }
        String contentType = archivo.getContentType();
        if (contentType == null || (!contentType.startsWith("image/") && !contentType.startsWith("video/"))) {
            throw new BusinessRuleException("Solo se permiten imágenes o videos");
        }
        if (archivo.getSize() > MAX_TAMANIO_BYTES) {
            throw new BusinessRuleException("El archivo supera los 50 MB");
        }
    }
}

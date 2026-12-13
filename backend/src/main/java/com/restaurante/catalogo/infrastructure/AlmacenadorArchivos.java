package com.restaurante.catalogo.infrastructure;

import com.restaurante.shared.domain.exception.BusinessRuleException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.util.UriComponentsBuilder;
import org.springframework.web.util.UriUtils;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.UUID;

/**
 * Guarda archivos (fotos y videos de productos) en el servidor de archivos propio (VM con nginx +
 * WebDAV, alcanzable por Tailscale). El archivo se envía con {@code PUT} a {@code upload-url}
 * autenticado con Basic Auth; la URL pública devuelta ({@code public-url} + ruta) es la que se guarda
 * en {@code producto.imagenUrl}, y el navegador la descarga directamente de la VM.
 * <p>
 * Sin configuración el backend arranca igual (entornos locales y pruebas); en ese caso, subir un
 * archivo responde con un error de negocio.
 */
@Component
public class AlmacenadorArchivos {

    private static final Logger log = LoggerFactory.getLogger(AlmacenadorArchivos.class);
    private static final long MAX_TAMANIO_BYTES = 50L * 1024 * 1024; // 50 MB

    private final RestClient restClient;
    private final String uploadUrl;
    private final String publicUrl;
    private final String authHeader;

    @Autowired
    public AlmacenadorArchivos(@Value("${app.media.upload-url:}") String uploadUrl,
                               @Value("${app.media.public-url:}") String publicUrl,
                               @Value("${app.media.usuario:}") String usuario,
                               @Value("${app.media.clave:}") String clave) {
        this(RestClient.builder().requestFactory(fabricaConTimeouts()).build(), uploadUrl, publicUrl, usuario, clave);
    }

    /** Para pruebas: cliente HTTP ya construido. */
    AlmacenadorArchivos(RestClient restClient, String uploadUrl, String publicUrl, String usuario, String clave) {
        this.restClient = restClient;
        this.uploadUrl = quitarBarraFinal(uploadUrl.trim());
        this.publicUrl = quitarBarraFinal(publicUrl.trim());
        this.authHeader = usuario.isBlank() ? null : "Basic " + Base64.getEncoder()
                .encodeToString((usuario.trim() + ":" + clave.trim()).getBytes(StandardCharsets.UTF_8));
    }

    /**
     * Sube el archivo al servidor de archivos y devuelve la URL pública.
     *
     * @param archivo archivo a subir (se valida tipo y tamaño aquí)
     * @param carpeta carpeta destino dentro del servidor (ej. "productos")
     * @return URL pública del archivo (ej. http://100.80.9.18/media/productos/abc.jpg)
     */
    public String guardar(MultipartFile archivo, String carpeta) {
        validar(archivo);
        exigirConfiguracion();

        String nombreArchivo = UUID.randomUUID() + "-" + nombreSeguro(archivo.getOriginalFilename());
        try {
            restClient.put()
                    .uri(construirUri(uploadUrl, carpeta, nombreArchivo))
                    .headers(this::autenticar)
                    .contentType(MediaType.parseMediaType(archivo.getContentType()))
                    .body(archivo.getBytes())
                    .retrieve()
                    .toBodilessEntity();
        } catch (Exception e) {
            log.error("No se pudo subir '{}/{}' al servidor de archivos", carpeta, nombreArchivo, e);
            throw new BusinessRuleException("No se pudo subir el archivo '" + archivo.getOriginalFilename() + "'");
        }
        return construirUri(publicUrl, carpeta, nombreArchivo).toString();
    }

    /**
     * Elimina del servidor el archivo al que apunta {@code url}, solo si es una URL pública de este
     * servidor ({@code public-url}). Las URLs históricas (otros servidores, R2, URLs externas) se ignoran.
     * Un fallo al borrar no se propaga: deja un archivo huérfano, no un dato inconsistente.
     *
     * @return true si el servidor confirmó el borrado
     */
    public boolean eliminar(String url) {
        String ruta = rutaDe(url);
        if (ruta == null || !configurado()) {
            return false;
        }
        try {
            restClient.delete()
                    .uri(URI.create(uploadUrl + "/" + UriUtils.encodePath(ruta, StandardCharsets.UTF_8)))
                    .headers(this::autenticar)
                    .retrieve()
                    .toBodilessEntity();
            return true;
        } catch (Exception e) {
            log.warn("No se pudo eliminar '{}' del servidor de archivos: {}", ruta, e.getMessage());
            return false;
        }
    }

    /** Ruta relativa del archivo si {@code url} pertenece a {@code public-url}; si no, null. */
    String rutaDe(String url) {
        if (url == null || publicUrl.isEmpty() || !url.startsWith(publicUrl + "/")) {
            return null;
        }
        String ruta = url.substring(publicUrl.length() + 1);
        int corte = ruta.indexOf('?');
        if (corte >= 0) {
            ruta = ruta.substring(0, corte);
        }
        ruta = UriUtils.decode(ruta, StandardCharsets.UTF_8);
        if (ruta.isBlank() || ruta.contains("..") || ruta.startsWith("/")) {
            return null;
        }
        return ruta;
    }

    private void autenticar(HttpHeaders headers) {
        if (authHeader != null) {
            headers.set(HttpHeaders.AUTHORIZATION, authHeader);
        }
    }

    private boolean configurado() {
        return !uploadUrl.isEmpty() && !publicUrl.isEmpty();
    }

    private void exigirConfiguracion() {
        if (!configurado()) {
            throw new BusinessRuleException("El almacenamiento de archivos no está configurado");
        }
    }

    private static SimpleClientHttpRequestFactory fabricaConTimeouts() {
        SimpleClientHttpRequestFactory fabrica = new SimpleClientHttpRequestFactory();
        fabrica.setConnectTimeout(Duration.ofSeconds(10));
        fabrica.setReadTimeout(Duration.ofSeconds(120)); // videos de hasta 50 MB por la red Tailscale
        return fabrica;
    }

    private static URI construirUri(String base, String carpeta, String nombreArchivo) {
        return UriComponentsBuilder.fromUriString(base)
                .pathSegment(carpeta, nombreArchivo)
                .build()
                .encode(StandardCharsets.UTF_8)
                .toUri();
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

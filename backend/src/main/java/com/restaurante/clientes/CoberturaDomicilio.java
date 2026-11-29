package com.restaurante.clientes;

import java.math.BigDecimal;

/**
 * Zona de entrega a domicilio. La interfaz vive aquí (en el módulo que la consume) y la implementa el módulo
 * {@code delivery}, que es dueño del radio y del punto de origen: así {@code clientes} no depende de
 * {@code delivery} (ya ocurre al revés) y no se forma un ciclo entre módulos.
 */
public interface CoberturaDomicilio {

    /**
     * Evalúa si un punto cae dentro de la zona de entrega. Sin radio configurado (o sin ubicación del restaurante
     * para medir) no hay límite y todo punto está dentro.
     *
     * @param lat latitud del punto de entrega, o null si el cliente no lo marcó
     * @param lng longitud del punto de entrega, o null si el cliente no lo marcó
     */
    EvaluacionCobertura evaluar(BigDecimal lat, BigDecimal lng);

    /**
     * Resultado de evaluar un punto.
     *
     * @param activa       hay un radio configurado y un origen desde el cual medirlo
     * @param dentro       el punto se puede atender (siempre true si no hay límite activo)
     * @param sinPunto     hay límite activo y el cliente no marcó su ubicación, así que no se puede medir
     * @param distanciaKm  distancia en línea recta al restaurante, o null si no se pudo calcular
     * @param radioKm      radio máximo configurado, o null si no hay límite
     */
    record EvaluacionCobertura(boolean activa, boolean dentro, boolean sinPunto,
                               BigDecimal distanciaKm, BigDecimal radioKm) {
    }
}

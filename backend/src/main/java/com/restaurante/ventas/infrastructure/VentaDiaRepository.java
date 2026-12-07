package com.restaurante.ventas.infrastructure;

import com.restaurante.ventas.domain.VentaCompletada;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

/** Lectura del acumulado diario ({@code tesoreria.ventas_dia}); solo lo escribe el upsert de {@link VentaCompletadaRepository}. */
public interface VentaDiaRepository extends Repository<VentaCompletada, Long> {

    /** Fila del acumulado de un día. */
    interface VentaDiaFila {
        String getFecha();

        BigDecimal getTotal();

        BigDecimal getTotalMesa();

        BigDecimal getTotalApp();

        int getNumeroPedidos();
    }

    @Query(value = """
            SELECT CAST(fecha AS VARCHAR) AS fecha, total AS total, total_mesa AS totalMesa, total_app AS totalApp,
                   numero_pedidos AS numeroPedidos
            FROM tesoreria.ventas_dia
            WHERE fecha BETWEEN :desde AND :hasta
            ORDER BY fecha DESC
            """, nativeQuery = true)
    List<VentaDiaFila> entre(@Param("desde") LocalDate desde, @Param("hasta") LocalDate hasta);

    @Query(value = """
            SELECT CAST(fecha AS VARCHAR) AS fecha, total AS total, total_mesa AS totalMesa, total_app AS totalApp,
                   numero_pedidos AS numeroPedidos
            FROM tesoreria.ventas_dia
            WHERE fecha = :fecha
            """, nativeQuery = true)
    Optional<VentaDiaFila> de(@Param("fecha") LocalDate fecha);
}

package com.restaurante.ventas.infrastructure;

import com.restaurante.ventas.domain.VentaCompletada;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public interface VentaCompletadaRepository extends JpaRepository<VentaCompletada, Long> {

    boolean existsByOrigenAndReferencia(String origen, String referencia);

    List<VentaCompletada> findByFechaOrderByCompletadoAtAscIdAsc(LocalDate fecha);

    /** Suma la venta al acumulado del día (lo crea si es la primera). Atómico frente a ventas concurrentes. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = """
            INSERT INTO tesoreria.ventas_dia (fecha, total, total_mesa, total_app, numero_pedidos, actualizado_at)
            VALUES (:fecha, :monto, :montoMesa, :montoApp, 1, :ahora)
            ON CONFLICT (fecha) DO UPDATE SET
                total = tesoreria.ventas_dia.total + EXCLUDED.total,
                total_mesa = tesoreria.ventas_dia.total_mesa + EXCLUDED.total_mesa,
                total_app = tesoreria.ventas_dia.total_app + EXCLUDED.total_app,
                numero_pedidos = tesoreria.ventas_dia.numero_pedidos + 1,
                actualizado_at = EXCLUDED.actualizado_at
            """, nativeQuery = true)
    void acumularEnDia(@Param("fecha") LocalDate fecha, @Param("monto") BigDecimal monto,
                       @Param("montoMesa") BigDecimal montoMesa, @Param("montoApp") BigDecimal montoApp,
                       @Param("ahora") Instant ahora);
}

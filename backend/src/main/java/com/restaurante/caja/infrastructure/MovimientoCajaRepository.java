package com.restaurante.caja.infrastructure;

import com.restaurante.caja.domain.MovimientoCaja;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface MovimientoCajaRepository extends JpaRepository<MovimientoCaja, Long> {

    List<MovimientoCaja> findByCajaId(Long cajaId);

    Page<MovimientoCaja> findByCajaId(Long cajaId, Pageable pageable);

    /**
     * Movimientos del período, para finanzas (RF-36 a RF-39). El filtro va en
     * la base de datos, no en memoria.
     */
    List<MovimientoCaja> findByCreatedAtBetween(Instant desde, Instant hasta);

    @Query("""
            select m from MovimientoCaja m
            where (:cajaId is null or m.cajaId = :cajaId)
              and (:tipo is null or upper(m.tipo) = upper(:tipo))
              and (:metodo is null or upper(m.metodo) = upper(:metodo))
              and (:desde is null or m.createdAt >= :desde)
              and (:hasta is null or m.createdAt < :hasta)
            """)
    Page<MovimientoCaja> buscar(@Param("cajaId") Long cajaId,
                                @Param("tipo") String tipo,
                                @Param("metodo") String metodo,
                                @Param("desde") Instant desde,
                                @Param("hasta") Instant hasta,
                                Pageable pageable);
}

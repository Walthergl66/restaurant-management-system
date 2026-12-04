package com.restaurante.comandas.infrastructure;

import com.restaurante.comandas.domain.ReimpresionComanda;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;

public interface ReimpresionComandaRepository extends JpaRepository<ReimpresionComanda, Long> {
    Page<ReimpresionComanda> findByComandaIdOrderByCreatedAtDesc(Long comandaId, Pageable pageable);

    Optional<ReimpresionComanda> findTopByOutboxEventoId(Long outboxEventoId);

    @Query("""
            select r from ReimpresionComanda r
            where (:numeroComanda is null or r.numeroComanda = :numeroComanda)
              and (:pedidoCodigo is null or upper(r.pedidoCodigo) like upper(concat('%', :pedidoCodigo, '%')))
              and (:solicitadoPor is null or upper(r.solicitadoPor) like upper(concat('%', :solicitadoPor, '%')))
              and (:estado is null or upper(r.estadoProcesamiento) = upper(:estado))
              and (:desde is null or r.createdAt >= :desde)
              and (:hasta is null or r.createdAt < :hasta)
            """)
    Page<ReimpresionComanda> buscar(@Param("numeroComanda") Integer numeroComanda,
                                    @Param("pedidoCodigo") String pedidoCodigo,
                                    @Param("solicitadoPor") String solicitadoPor,
                                    @Param("estado") String estado,
                                    @Param("desde") Instant desde,
                                    @Param("hasta") Instant hasta,
                                    Pageable pageable);
}

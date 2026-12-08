package com.restaurante.caja.infrastructure;

import com.restaurante.caja.domain.Caja;
import com.restaurante.caja.domain.EstadoCaja;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface CajaRepository extends JpaRepository<Caja, Long> {

    Optional<Caja> findByEstado(EstadoCaja estado);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM Caja c WHERE c.id = :id")
    Optional<Caja> findByIdParaActualizar(@Param("id") Long id);

    List<Caja> findAllByOrderByAbiertaAtDesc();

    @Query("SELECT c FROM Caja c WHERE c.abiertaAt < :hasta AND (c.cerradaAt IS NULL OR c.cerradaAt > :desde) "
            + "ORDER BY c.abiertaAt")
    List<Caja> findAbiertasEntre(@Param("desde") java.time.Instant desde, @Param("hasta") java.time.Instant hasta);

    Page<Caja> findAllByOrderByAbiertaAtDesc(Pageable pageable);

    Optional<Caja> findFirstByEstadoOrderByCerradaAtDesc(EstadoCaja estado);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM Caja c WHERE c.id = :id AND c.estado = com.restaurante.caja.domain.EstadoCaja.CERRADA")
    Optional<Caja> findCerradaByIdParaActualizar(@Param("id") Long id);
}

package com.restaurante.caja.infrastructure;

import com.restaurante.caja.domain.ArqueoCaja;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ArqueoCajaRepository extends JpaRepository<ArqueoCaja, Long> {
    List<ArqueoCaja> findByCajaIdOrderByCreatedAtDesc(Long cajaId);
    Optional<ArqueoCaja> findTopByCajaIdOrderByCreatedAtDesc(Long cajaId);
}

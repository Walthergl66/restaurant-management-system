package com.restaurante.cobros.infrastructure;

import com.restaurante.cobros.domain.CobroPedidoApp;
import com.restaurante.cobros.domain.EstadoCobro;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface CobroPedidoAppRepository extends JpaRepository<CobroPedidoApp, Long> {

    Optional<CobroPedidoApp> findByPedidoClienteId(Long pedidoClienteId);

    boolean existsByPedidoClienteIdAndEstado(Long pedidoClienteId, EstadoCobro estado);

    /** Ids de los pedidos que ya tienen un cobro (en cualquier estado). */
    List<CobroPedidoApp> findByPedidoClienteIdIn(Collection<Long> pedidoClienteIds);
}

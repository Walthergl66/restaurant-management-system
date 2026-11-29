package com.restaurante.cobros.infrastructure;

import com.restaurante.cobros.domain.CobroPedidoApp;
import com.restaurante.cobros.domain.EstadoCobro;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface CobroPedidoAppRepository extends JpaRepository<CobroPedidoApp, Long> {

    Optional<CobroPedidoApp> findByPedidoClienteId(Long pedidoClienteId);

    boolean existsByPedidoClienteIdAndEstado(Long pedidoClienteId, EstadoCobro estado);

    /** Efectivo cobrado contra entrega y aún sin rendir, del más antiguo al más reciente. */
    List<CobroPedidoApp> findByEstadoOrderByIdAsc(EstadoCobro estado);

    /** Cobros pagados cuyo dinero llegó a la caja dentro del período. */
    List<CobroPedidoApp> findByEstadoAndPagadoAtBetweenOrderByPagadoAtAsc(EstadoCobro estado, Instant desde, Instant hasta);

    List<CobroPedidoApp> findByEstadoAndCobradoPorOrderByIdAsc(EstadoCobro estado, String cobradoPor);

    /** Ids de los pedidos que ya tienen un cobro (en cualquier estado). */
    List<CobroPedidoApp> findByPedidoClienteIdIn(Collection<Long> pedidoClienteIds);
}

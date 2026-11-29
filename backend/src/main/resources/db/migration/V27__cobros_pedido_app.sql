-- =====================================================================
-- Cobro de los pedidos de la app (retiro y domicilio).
--
--  - Retiro: se paga en caja antes de entregarlo en el mostrador.
--  - Domicilio con transferencia: el cajero la verifica antes de enviarlo.
--  - Domicilio en efectivo: lo cobra el repartidor contra entrega (POR_RENDIR) y
--    lo rinde al cajero, que recién entonces lo marca PAGADO y lo registra
--    como ingreso de la caja.
--
-- Un pedido tiene a lo sumo un cobro. Idempotente: puede reaplicarse sin
-- cambiar el resultado.
-- =====================================================================

CREATE TABLE IF NOT EXISTS tesoreria.cobros_pedido_app (
    id                 BIGSERIAL PRIMARY KEY,
    pedido_cliente_id  BIGINT        NOT NULL REFERENCES comercial.pedidos_clientes (id),
    metodo             VARCHAR(20)   NOT NULL
                       CHECK (metodo IN ('EFECTIVO', 'TARJETA', 'TRANSFERENCIA', 'OTRO')),
    monto              NUMERIC(12,2) NOT NULL CHECK (monto > 0),
    estado             VARCHAR(20)   NOT NULL CHECK (estado IN ('POR_RENDIR', 'PAGADO')),
    cobrado_por        VARCHAR(50)   NOT NULL,
    repartidor_id      BIGINT,
    referencia         VARCHAR(80),
    caja_id            BIGINT        REFERENCES tesoreria.cajas (id),
    recibido_por       VARCHAR(50),
    monto_recibido     NUMERIC(12,2) CHECK (monto_recibido IS NULL OR monto_recibido >= 0),
    motivo_diferencia  VARCHAR(200),
    pagado_at          TIMESTAMPTZ,
    version            BIGINT        NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ   NOT NULL DEFAULT now(),
    created_by         VARCHAR(50),
    updated_by         VARCHAR(50),
    CONSTRAINT uq_cobro_pedido_app UNIQUE (pedido_cliente_id)
);

CREATE INDEX IF NOT EXISTS idx_cobros_pedido_app_estado ON tesoreria.cobros_pedido_app (estado);
CREATE INDEX IF NOT EXISTS idx_cobros_pedido_app_cobrador ON tesoreria.cobros_pedido_app (cobrado_por, estado);

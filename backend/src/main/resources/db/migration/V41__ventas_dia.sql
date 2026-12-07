-- Ventas por día a partir de pedidos completados (entregados y cobrados). Una fila por pedido
-- (origen, referencia) y un acumulado por día local del negocio, mantenido al insertar cada venta.
CREATE TABLE IF NOT EXISTS tesoreria.ventas_completadas (
    id            BIGSERIAL PRIMARY KEY,
    origen        VARCHAR(10)   NOT NULL CHECK (origen IN ('MESA', 'APP')),
    referencia    VARCHAR(40)   NOT NULL,
    monto         NUMERIC(12,2) NOT NULL CHECK (monto >= 0),
    completado_at TIMESTAMPTZ   NOT NULL,
    fecha         DATE          NOT NULL,
    created_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CONSTRAINT uq_venta_completada UNIQUE (origen, referencia)
);

CREATE INDEX IF NOT EXISTS idx_ventas_completadas_fecha ON tesoreria.ventas_completadas (fecha);

CREATE TABLE IF NOT EXISTS tesoreria.ventas_dia (
    fecha          DATE          PRIMARY KEY,
    total          NUMERIC(12,2) NOT NULL,
    total_mesa     NUMERIC(12,2) NOT NULL,
    total_app      NUMERIC(12,2) NOT NULL,
    numero_pedidos INT           NOT NULL,
    actualizado_at TIMESTAMPTZ   NOT NULL
);

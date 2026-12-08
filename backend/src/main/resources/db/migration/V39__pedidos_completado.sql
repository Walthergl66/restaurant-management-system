-- Un pedido de mesa queda "completado" cuando está entregado Y cobrado; completado_at es el
-- instante en que se cumplió la segunda condición y no cambia después.
ALTER TABLE operaciones.pedidos ADD COLUMN IF NOT EXISTS entregado_at TIMESTAMPTZ NULL;
ALTER TABLE operaciones.pedidos ADD COLUMN IF NOT EXISTS cobrado_at TIMESTAMPTZ NULL;
ALTER TABLE operaciones.pedidos ADD COLUMN IF NOT EXISTS completado_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_pedidos_completado_at ON operaciones.pedidos (completado_at);

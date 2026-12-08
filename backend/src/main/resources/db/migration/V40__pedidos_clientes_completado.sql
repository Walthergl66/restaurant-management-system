-- Un pedido de la app queda "completado" cuando está entregado Y cobrado; completado_at es el
-- instante en que se cumplió la segunda condición y no cambia después.
ALTER TABLE comercial.pedidos_clientes ADD COLUMN IF NOT EXISTS entregado_at TIMESTAMPTZ NULL;
ALTER TABLE comercial.pedidos_clientes ADD COLUMN IF NOT EXISTS cobrado_at TIMESTAMPTZ NULL;
ALTER TABLE comercial.pedidos_clientes ADD COLUMN IF NOT EXISTS completado_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_pedidos_clientes_completado_at ON comercial.pedidos_clientes (completado_at);

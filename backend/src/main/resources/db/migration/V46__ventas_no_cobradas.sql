-- Un pedido que pasa un día sin cobrarse se marca como NO COBRADO y ya no puede cobrarse.
ALTER TABLE operaciones.pedidos ADD COLUMN no_cobrado_at TIMESTAMPTZ;
ALTER TABLE comercial.pedidos_clientes ADD COLUMN no_cobrado_at TIMESTAMPTZ;

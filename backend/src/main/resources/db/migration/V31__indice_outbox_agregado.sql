-- La web consulta la ultima orden de impresion de cada comanda (subconsulta max(id) por
-- tipo y agregado_id) en cada listado; sin este indice recorre toda la tabla outbox.
CREATE INDEX IF NOT EXISTS idx_outbox_tipo_agregado ON auditoria.outbox (tipo, agregado_id, id);

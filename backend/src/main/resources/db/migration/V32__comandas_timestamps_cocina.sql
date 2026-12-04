-- Timestamps reales del ciclo de cocina para KDS/FIFO.
-- No se rellenan fechas históricas inventadas: las comandas existentes conservan NULL
-- cuando no hay evidencia verificable del momento real.

ALTER TABLE operaciones.comandas
    ADD COLUMN IF NOT EXISTS iniciado_preparacion_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS listo_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_comandas_recibida_cocina
    ON operaciones.comandas (created_at);

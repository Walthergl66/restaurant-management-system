-- =====================================================================
-- Radio máximo de entrega a domicilio.
--
-- El administrador define hasta dónde se entrega, medido en línea recta
-- desde el restaurante (el mismo círculo que ve en el mapa). NULL = sin
-- límite. Se valida en el backend al crear y confirmar un domicilio.
--
-- Idempotente: puede reaplicarse sin cambiar el resultado.
-- =====================================================================

ALTER TABLE delivery.config_restaurante
    ADD COLUMN IF NOT EXISTS radio_max_km NUMERIC(6,2);

ALTER TABLE delivery.config_restaurante
    DROP CONSTRAINT IF EXISTS config_restaurante_radio_max_km_check;

ALTER TABLE delivery.config_restaurante
    ADD CONSTRAINT config_restaurante_radio_max_km_check
    CHECK (radio_max_km IS NULL OR (radio_max_km > 0 AND radio_max_km <= 500));

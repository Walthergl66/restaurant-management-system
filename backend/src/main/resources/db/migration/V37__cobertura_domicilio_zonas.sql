-- =====================================================================
-- Zona de cobertura a domicilio: modalidad (desactivada/radio/personalizada),
-- polígonos geográficos y migración del radio existente.
--
-- Semántica:
--   DESACTIVADA    -> el restaurante no acepta domicilios.
--   RADIO          -> cobertura por radio_max_km desde el restaurante.
--   POLIGONO       -> cobertura por uno o más polígonos (zonas_geojson).
--   NO_CONFIGURADA -> sin zona válida; no se permiten domicilios hasta configurar.
--
-- Compatibilidad: si ya existía un radio válido se conserva como RADIO; si el
-- radio era nulo ("sin límite" anterior) queda NO_CONFIGURADA, tal como exige la
-- nueva política (no se asigna una distancia arbitraria).
-- =====================================================================

ALTER TABLE delivery.config_restaurante
    ADD COLUMN IF NOT EXISTS tipo_cobertura VARCHAR(20);

ALTER TABLE delivery.config_restaurante
    ADD COLUMN IF NOT EXISTS zonas_geojson JSONB;

UPDATE delivery.config_restaurante
SET tipo_cobertura = CASE
    WHEN radio_max_km IS NOT NULL THEN 'RADIO'
    ELSE 'NO_CONFIGURADA'
END
WHERE tipo_cobertura IS NULL;

ALTER TABLE delivery.config_restaurante
    ALTER COLUMN tipo_cobertura SET NOT NULL;

ALTER TABLE delivery.config_restaurante
    ALTER COLUMN tipo_cobertura SET DEFAULT 'NO_CONFIGURADA';

ALTER TABLE delivery.config_restaurante
    DROP CONSTRAINT IF EXISTS config_restaurante_tipo_cobertura_check;

ALTER TABLE delivery.config_restaurante
    ADD CONSTRAINT config_restaurante_tipo_cobertura_check
    CHECK (tipo_cobertura IN ('DESACTIVADA', 'RADIO', 'POLIGONO', 'NO_CONFIGURADA'));

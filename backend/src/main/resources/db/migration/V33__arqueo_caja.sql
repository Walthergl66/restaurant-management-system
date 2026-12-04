-- Arqueo de caja por turno: permite registrar conteo manual o por denominaciones.
CREATE TABLE tesoreria.arqueos_caja (
    id              BIGSERIAL PRIMARY KEY,
    caja_id         BIGINT NOT NULL REFERENCES tesoreria.cajas(id),
    usuario         VARCHAR(100) NOT NULL,
    metodo_conteo   VARCHAR(20) NOT NULL, -- MANUAL | DENOMINACIONES
    efectivo_esperado NUMERIC(12,2) NOT NULL,
    efectivo_contado  NUMERIC(12,2) NOT NULL,
    diferencia        NUMERIC(12,2) NOT NULL,
    resultado         VARCHAR(20) NOT NULL, -- CUADRADA | FALTANTE | SOBRANTE
    observaciones     VARCHAR(500),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by      VARCHAR(50),
    updated_by      VARCHAR(50)
);

CREATE INDEX idx_arqueos_caja_caja_id ON tesoreria.arqueos_caja(caja_id);

CREATE TABLE tesoreria.arqueo_denominaciones (
    id          BIGSERIAL PRIMARY KEY,
    arqueo_id   BIGINT NOT NULL REFERENCES tesoreria.arqueos_caja(id) ON DELETE CASCADE,
    tipo        VARCHAR(10) NOT NULL, -- BILLETE | MONEDA
    valor_nominal NUMERIC(12,2) NOT NULL,
    cantidad    INTEGER NOT NULL CHECK (cantidad >= 0),
    subtotal    NUMERIC(12,2) NOT NULL
);

CREATE INDEX idx_arqueo_denominaciones_arqueo_id ON tesoreria.arqueo_denominaciones(arqueo_id);

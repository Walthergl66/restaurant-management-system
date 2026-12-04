-- Distingue movimientos que afectan efectivo físico de los que solo registran cobros electrónicos.
ALTER TABLE tesoreria.caja_movimientos
    ADD COLUMN IF NOT EXISTS afecta_efectivo BOOLEAN NOT NULL DEFAULT TRUE;

-- Los cobros por transferencia/tarjeta registrados históricamente como INGRESO no deberían afectar efectivo físico.
-- Solo se ajustan registros con metodo electrónico claramente identificable; no se tocan ambiguos.
UPDATE tesoreria.caja_movimientos
SET afecta_efectivo = FALSE
WHERE upper(tipo) = 'INGRESO'
  AND metodo IS NOT NULL
  AND upper(metodo) IN ('TRANSFERENCIA', 'TARJETA');

-- Continuidad de caja: fondo restante, retiro de recaudación, vínculo turno anterior y auditoría de ajuste de apertura.
ALTER TABLE tesoreria.cajas
    ADD COLUMN IF NOT EXISTS retiro_recaudacion NUMERIC(12,2),
    ADD COLUMN IF NOT EXISTS fondo_restante NUMERIC(12,2),
    ADD COLUMN IF NOT EXISTS fondo_sugerido NUMERIC(12,2),
    ADD COLUMN IF NOT EXISTS fondo_origen VARCHAR(30),
    ADD COLUMN IF NOT EXISTS turno_anterior_id BIGINT REFERENCES tesoreria.cajas(id),
    ADD COLUMN IF NOT EXISTS ajuste_apertura_monto_sugerido NUMERIC(12,2),
    ADD COLUMN IF NOT EXISTS ajuste_apertura_motivo VARCHAR(200);

-- Configuración de caja reutilizando el sistema existente de parámetros.
INSERT INTO configuracion.parametros (clave, valor, tipo, descripcion) VALUES
    ('caja.fondo_predeterminado', '20.00', 'NUMERICO', 'Fondo inicial predeterminado para apertura de caja'),
    ('caja.arrastre_automatico', 'true', 'BOOLEANO', 'Arrastrar fondo restante del turno anterior al abrir caja'),
    ('caja.permitir_ajuste_apertura', 'true', 'BOOLEANO', 'Permitir ajuste justificado del fondo sugerido al abrir caja'),
    ('caja.sugerir_retiro_cierre', 'true', 'BOOLEANO', 'Sugerir retiro de recaudación al cerrar caja')
ON CONFLICT (clave) DO NOTHING;

-- El cierre de caja guardaba el concepto del retiro con el acento perdido
-- ("Retiro de recaudaci?n al cierre"). Corrige los movimientos ya guardados;
-- solo cambia el texto, no los montos ni las fechas.
UPDATE tesoreria.caja_movimientos
SET concepto = 'Retiro de recaudación al cierre'
WHERE concepto = 'Retiro de recaudaci?n al cierre';

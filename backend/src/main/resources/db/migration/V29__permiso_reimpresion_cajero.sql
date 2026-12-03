-- =====================================================================
-- Permiso de reimpresión de comandas para CAJERO.
--
-- La impresión/reimpresión operativa de comandas y comprobantes pertenece al
-- personal autorizado (cajero/administración), no a un rol de personal
-- separado. El agente automático de impresión usa los endpoints de
-- comandas/impresión con permisos mínimos; esta migración solo amplía el
-- permiso explícito de reimpresión manual.
--
-- Idempotente.
-- =====================================================================

INSERT INTO seguridad.roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id
FROM seguridad.roles r
JOIN seguridad.permisos p ON p.codigo IN (
    'comandas:reenviar'
)
WHERE r.codigo = 'CAJERO'
ON CONFLICT DO NOTHING;

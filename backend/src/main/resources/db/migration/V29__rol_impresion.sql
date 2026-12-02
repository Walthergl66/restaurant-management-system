-- =====================================================================
-- Rol IMPRESION: cuenta técnica del agente local que imprime las comandas.
--
--   1. Crea el rol IMPRESION (categoría EMPLEADO, asignable desde el panel
--      pero NO configurable) con un único permiso: ver comandas (lista y
--      confirma las órdenes de impresión pendientes).
--   2. Concede al CAJERO la reimpresión de comandas (comandas:reenviar).
--
-- Idempotente: puede reaplicarse sin duplicar nada.
-- =====================================================================

-- 1. El rol IMPRESION
INSERT INTO seguridad.roles (codigo, descripcion, categoria_id, asignable_por_admin, configurable, origen)
SELECT 'IMPRESION',
       'Cuenta técnica del agente que imprime las comandas; no es para personal',
       c.id, TRUE, FALSE, 'ADMIN'
FROM seguridad.categorias_roles c
WHERE c.codigo = 'EMPLEADO'
  AND NOT EXISTS (SELECT 1 FROM seguridad.roles WHERE codigo = 'IMPRESION');

SELECT setval('seguridad.roles_id_seq', (SELECT MAX(id) FROM seguridad.roles));

INSERT INTO seguridad.roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id
FROM seguridad.roles r
JOIN seguridad.permisos p ON p.codigo = 'comandas:ver'
WHERE r.codigo = 'IMPRESION'
ON CONFLICT DO NOTHING;

-- 2. CAJERO: puede reimprimir comandas.
INSERT INTO seguridad.roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id
FROM seguridad.roles r
JOIN seguridad.permisos p ON p.codigo = 'comandas:reenviar'
WHERE r.codigo = 'CAJERO'
ON CONFLICT DO NOTHING;

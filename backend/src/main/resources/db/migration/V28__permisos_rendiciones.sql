-- =====================================================================
-- Permisos de la rendición del efectivo de los repartidores.
--
--  - pagos:rendiciones      recibir el efectivo que un repartidor cobró contra entrega (CAJERO y ADMIN).
--  - pagos:rendiciones-ver  ver cuánto debe cada repartidor (CAJERO, ADMIN y MESERO, este último solo lectura).
--
-- Los usuarios con permisos EXPLÍCITOS no los reciben solos: el administrador debe marcárselos.
-- =====================================================================

INSERT INTO seguridad.permisos (codigo, modulo, descripcion) VALUES
 ('pagos:rendiciones',     'pagos', 'Recibir el efectivo que un repartidor cobró contra entrega'),
 ('pagos:rendiciones-ver', 'pagos', 'Ver el efectivo que cada repartidor debe rendir al cajero')
ON CONFLICT (codigo) DO NOTHING;

SELECT setval('seguridad.permisos_id_seq', (SELECT MAX(id) FROM seguridad.permisos));

INSERT INTO seguridad.roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id
FROM seguridad.roles r
JOIN seguridad.permisos p ON p.codigo IN ('pagos:rendiciones', 'pagos:rendiciones-ver')
WHERE r.codigo IN ('ADMIN', 'CAJERO')
ON CONFLICT DO NOTHING;

INSERT INTO seguridad.roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id
FROM seguridad.roles r
JOIN seguridad.permisos p ON p.codigo = 'pagos:rendiciones-ver'
WHERE r.codigo = 'MESERO'
ON CONFLICT DO NOTHING;

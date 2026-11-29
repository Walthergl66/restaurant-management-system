-- =====================================================================
-- Permiso para enviar un domicilio a entrega ("enviado para entrega").
--
-- Lo usan cocina y mesero desde el mostrador. El administrador lo recibe
-- por el trigger de V10 y, además, de forma explícita e idempotente.
-- Los usuarios con permisos EXPLÍCITOS no lo reciben solos: el administrador
-- debe marcárselo.
-- =====================================================================

INSERT INTO seguridad.permisos (codigo, modulo, descripcion) VALUES
 ('pedidos:despachar', 'pedidos', 'Enviar para entrega un pedido a domicilio que está listo')
ON CONFLICT (codigo) DO NOTHING;

SELECT setval('seguridad.permisos_id_seq', (SELECT MAX(id) FROM seguridad.permisos));

INSERT INTO seguridad.roles_permisos (rol_id, permiso_id)
SELECT r.id, p.id
FROM seguridad.roles r
JOIN seguridad.permisos p ON p.codigo = 'pedidos:despachar'
WHERE r.codigo IN ('ADMIN', 'COCINA', 'MESERO')
ON CONFLICT DO NOTHING;

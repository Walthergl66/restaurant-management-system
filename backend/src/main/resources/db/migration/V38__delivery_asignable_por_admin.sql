-- =====================================================================
-- El administrador crea y gestiona las cuentas de repartidor (rol DELIVERY).
--
-- V10 dejó DELIVERY como "solo auto-registro" (asignable_por_admin = FALSE). El
-- auto-registro de repartidores se eliminó: ahora el administrador crea la cuenta
-- desde Usuarios y Roles, la entrega al repartidor y controla su contraseña, su
-- estado y su habilitación. `configurable` sigue en FALSE: el rol conserva sus
-- permisos por defecto (no admite permisos personalizados).
-- =====================================================================
UPDATE seguridad.roles
SET asignable_por_admin = TRUE,
    origen = 'ADMIN'
WHERE codigo = 'DELIVERY';

# Módulos y funciones

Inventario funcional derivado de los paquetes del backend, rutas de la web y documentación de componentes. No sustituye los permisos efectivos definidos por la API.

## API

El backend es un monolito modular Spring Modulith bajo `com.restaurante`.

| Módulo | Responsabilidad observada |
|---|---|
| `usuarios` | Inicio/cierre de sesión, renovación de tokens, perfil, registro de clientes (los repartidores los crea el administrador), verificación de correo, recuperación/cambio de contraseña, administración de usuarios, taxonomía de roles, catálogo y asignación de permisos. Roles y permisos controlan acceso a funciones. Entre los roles asignables están `COCINA`, `CAJERO`, `MESERO` y `DELIVERY` (el repartidor nace habilitado, con celular obligatorio, y sin recuperación de contraseña por correo); `IMPRESION` es una identidad técnica que no se asigna desde el panel: el agente de impresión se autentica con la clave `AGENTE_IMPRESION_CLAVE` (encabezado `X-Agente-Clave`), válida solo para consultar y confirmar órdenes de impresión. |
| `clientes` | Perfil del cliente, menú, carrito, pedidos e historial, direcciones y métodos de pago mediante contratos SPI/API cliente. También expone un monitor de solo lectura de pedidos no borrador para `ADMIN`/`CAJERO` con `pedidos:ver`, reutilizando `PedidoClienteSPI` sin incluir PIN ni IDs de cliente/dirección. Mesero o cocina entregan en el mostrador los pedidos de retiro y envían los domicilios a entrega; cada domicilio tiene un PIN de 4 dígitos que solo ve su dueño. |
| `catalogo` | Categorías, áreas de preparación, productos, extras y menú público consultable, incluso para pedidos desde QR. |
| `configuracion` | Parámetros operativos e impresoras disponibles para la operación. |
| `mesas` | Consulta, creación/edición y habilitación de mesas para el servicio de salón, y gestión de las **zonas** del restaurante (Salón, Terraza…): el administrador las crea, ordena y elimina, y cada mesa se ubica en una. |
| `pedidos` | Crear pedidos, agregar/editar líneas, ingredientes removidos y extras; confirmar, cancelar y avanzar estados de preparación, disponibilidad y entrega/retiro. El mesero marca `ENTREGADO` el pedido de salón servido. Un pedido de mesa queda **completado** (`completadoAt`) cuando está entregado y cobrado: al cobrar la cuenta (`cuentas` llama a `Pedidos.marcarCobradosDeCuenta`; cerrar la cuenta sin cobrar no lo hace) los pedidos `LISTO` pasan a `ENTREGADO` en ese instante y los que siguen en cocina se completan al entregarse. `completadoAt` se fija una sola vez y se publica `PedidoCompletado` en la misma transacción. |
| `comandas` | Crear comandas por preparación, listar/gestionar estados, recuperar trabajos pendientes de impresión, reenviar impresión y reportar errores (cada error cuenta un intento: la orden sigue pendiente hasta agotar `app.impresion.reintentos-max` y entonces queda `FALLIDO`; cada comanda expone `impresion` con el estado de su última orden, calculado por lote). La integración de impresión usa el patrón outbox descrito en documentación técnica. Listado de comandas activas para cocina, con la mesa o la forma de entrega (retiro/domicilio) de cada una; las cancelaciones se dan por enteradas. |
| `cobros` | Cobro de los pedidos de la app: el cajero cobra en caja el retiro y verifica la transferencia de un domicilio; cada cobro deja su ingreso en la caja abierta. El retiro no se entrega ni la transferencia se envía sin estar cobrados. |
| `cuentas` | Consultar cuentas, añadir consumos, calcular importes con reglas monetarias centralizadas y cerrar cuentas. |
| `pagos` | Registrar cobros de cuentas, líneas y medios de pago/documentos asociados; soporta el flujo de facturación. Cobra en **efectivo o transferencia** (los métodos habilitados se configuran; la tarjeta queda para la pasarela). |
| `facturacion` | Emitir y consultar comprobantes vinculados al cobro mediante el emisor configurado. |
| `caja` | Apertura de caja, registro de movimientos/egresos y cierre con resumen. |
| `anulaciones` | Solicitar y revisar anulaciones sujetas a permisos y al flujo de aprobación de la API. Una vez cobrada la cuenta del pedido, tanto solicitar como aprobar se rechazan (422): el dinero cobrado se devuelve aparte, no se anula. |
| `reportes` | Consultas agregadas para reportes operativos y de ventas (incluye lo cobrado de los pedidos de la app; el desglose por producto de la app queda pendiente). |
| `finanzas` | Consultas financieras asociadas a la operación y sus cobros (cuentas de mesa y pedidos de la app ya cobrados). |
| `auditoria` | Registrar y consultar eventos auditables con contexto de la petición. |
| `delivery` | Reparto a domicilio: habilitación y suspensión de repartidores (el listado incluye las cuentas DELIVERY aún sin habilitar y se rechaza suspender con entregas activas), asignación/toma de pedidos, recorridos, incidencias y doble confirmación con PIN. Ubicación del restaurante como origen y **cobertura de entrega configurable** (`DESACTIVADA`, `RADIO`, `POLIGONO`, `NO_CONFIGURADA`) persistida en BD; validación geográfica centralizada en backend (Haversine/punto en polígono) aplicada al crear y confirmar domicilios. ORS se conserva para búsqueda de direcciones y rutas/vista previa, no para decidir cobertura. |
| `archivos` | Lectura de los archivos multimedia ya vinculados a productos (redirige a la base pública de lectura); las cargas nuevas las hace el catálogo en Cloudflare R2 (`AlmacenadorArchivos`, AWS SDK v2), que también elimina el archivo reemplazado si estaba en R2. |

## Aplicaciones cliente

- **Web** (`frontend/src/app`, `frontend/src/features`): login (solo administrador y cajero), dashboard, mesas y zonas del restaurante, monitor de pedidos de salón y de la app, monitor de comandas (solo lectura), cuentas, caja, catálogo de productos, administración de usuarios, auditoría, anulaciones y reportes. El dashboard y monitor combinan los orígenes de salón y de pedidos de cliente; retiro y domicilio se distinguen como origen, y sus detalles tienen una ruta web propia. El código visible de mesa (`M01`) se deriva de `numero`; en vistas de pedidos se obtiene el número a partir de `mesaId` mediante el catálogo de mesas. El rewrite de Next.js enruta `/api/*` al backend.
- **Móvil** (`mobile/src/app`, `mobile/src/features`): registro/login, verificación y recuperación de cuenta; exploración de menú y producto, carrito, checkout, seguimiento e historial de pedidos, direcciones y métodos de pago; vistas de ayuda, términos y privacidad; atención de mesas y pedidos para meseros (con una pestaña de cocina) pantalla de comandas para el rol cocina y entrega de pedidos listos (mostrador) por mesero y cocina; app del repartidor (mis entregas, rutas, recorridos individuales y de varias entregas, incidencias).
- **Base de datos** (`backend/src/main/resources/db/migration`): migraciones Flyway; el repositorio ya no incluye scripts de respaldo (pendiente de definir).

## Responsabilidades transversales

Seguridad y autorización se implementan en `usuarios` y configuración Spring Security. Persistencia se organiza mediante repositorios JPA. La web mantiene estado remoto con TanStack Query y estado de interfaz/sesión con Zustand. Correo se integra con Brevo; la configuración de impresoras y los flujos de impresión se reparten entre configuración y comandas. El agente local `print-agent/` (fuera del backend) consulta la cola de impresión con el rol `IMPRESION`, imprime y confirma ([impresión de comandas](../operacion/impresion.md)).

## Verificación

Los endpoints y permisos publicados se detallan en [API](../api/README.md). Los módulos deben mantenerse alineados con los paquetes fuente y las pruebas de modularidad; este inventario resume responsabilidades visibles y no especifica reglas de negocio que no estén documentadas.

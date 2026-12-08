# Módulos y funciones

El sistema cubre operación de salón, pedidos y preparación, cobros, caja, administración y atención digital a clientes. El inventario funcional está organizado por [responsabilidad de módulos](../arquitectura/modulos-y-funciones.md); los módulos del backend se corresponden con paquetes Spring Modulith.

## Capacidades

- **Acceso y administración:** inicio de sesión, usuarios, roles, permisos, verificación de correo y recuperación de contraseña. El rol técnico `IMPRESION` es la cuenta del agente de impresión y no entra a la web.
- **Catálogo y configuración:** productos, categorías, parámetros e impresoras.
- **Operación de restaurante:** mesas, pedidos, comandas por área de preparación (impresas por el agente local `print-agent/`, ver [impresión de comandas](../operacion/impresion.md)), cuentas y adiciones.
- **Cierre comercial:** cobros, métodos de pago, comprobantes, anulaciones, caja, reportes y ventas por día de pedidos completados.
- **Control:** auditoría de eventos.
- **Canales:** web de administración y caja, y aplicación móvil para cliente, mesero, cocina y repartidor ([quién hace qué](../producto/canales-y-roles.md)).

Los detalles de endpoints y permisos se consultan en [API](../api/README.md); pantallas y operación por canal están descritas en README de cada componente.

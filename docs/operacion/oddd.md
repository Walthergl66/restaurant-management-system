# ODDD — Definición operativa

En este repositorio se usa ODDD como documento de diseño/definición operativa; no se encontró una expansión oficial de la sigla.

## Componentes en ejecución

Docker Compose levanta backend Spring y web Next.js. PostgreSQL es externo y se configura con `DB_*`. La aplicación móvil se distribuye/ejecuta aparte mediante Expo. Ver [guía de producción](despliegue.md).

Para dos instancias de backend, el gateway opcional de `gateway/` se despliega
por separado y proporciona failover HTTP para frontend y mobile. Configura sus
upstreams según la red de cada despliegue y ubica el gateway en un host
independiente de ambos backends. Consulta la [guía de gateway HA](gateway-ha.md).

Para desarrollo local hay una alternativa independiente: `database/compose.dev.yml`
levanta únicamente PostgreSQL en Docker. `database/run-backend-dev.ps1` inicia ese
servicio y ejecuta el backend con Maven, usando `database/.env.dev` sin cambiar
la conexión de la VM guardada en `backend/.env`.

Al ejecutar el backend directamente con Maven (por ejemplo, desde WSL), el perfil
base limita Hikari a 3 conexiones máximas y 1 ociosa para reducir el consumo sobre
una base compartida. El perfil `prod` conserva 20 máximas y 5 ociosas. Estos
límites son por instancia; varias instancias pueden sumar sus conexiones contra
el límite del servidor PostgreSQL. Véase también [README del backend](../../backend/README.md).

## Inicio

1. Crear una base PostgreSQL accesible y un usuario con permisos para migraciones.
2. Configurar `backend/.env` según `backend/.env.example`, incluyendo credenciales, `DB_HOST` y `DB_SSLMODE`.
3. Copiar las plantillas de cada componente a `backend/.env`, `frontend/.env` y `mobile/.env` según corresponda. Iniciar el entorno web y API con `docker compose --env-file backend/.env --env-file frontend/.env up --build -d` desde la raíz. La web se publica en `http://localhost:7070` (puerto interno 3000) y la API en 8080. Cambiar `FRONTEND_PORT` en `frontend/.env` o `BACKEND_PORT` en `backend/.env` según se necesite. Para producción, cargar `backend/.env` con `--env-file` y usar `docker-compose.prod.yml`.
4. En Compose de desarrollo, Next.js corre en modo `dev` con el código de `frontend/` montado como volumen; los cambios de archivos se recargan automáticamente. Las dependencias y la caché `.next` usan volúmenes Docker. Tras cambiar dependencias, ejecuta `docker compose exec frontend npm ci` y recrea el frontend. Next.js proxea `/api/*` al servicio backend; Flyway aplica migraciones al iniciar backend.

Al ejecutar `npm run dev` y acceder desde otro origen (por ejemplo, mediante
Tailscale), si Next.js bloquea `/_next/hmr`, define
`NEXT_ALLOWED_DEV_ORIGINS` en `frontend/.env` con el hostname o IP de origen,
sin protocolo ni puerto. Se pueden separar varios hosts con comas; reinicia el
servidor de desarrollo después de cambiar la variable. Esto permite los
recursos de desarrollo de Next.js y no sustituye la configuración de
conectividad ni publica el servicio por sí mismo.

## Migraciones y archivos multimedia

Las migraciones Flyway que ya se aplicaron son inmutables: los cambios nuevos
deben usar una versión posterior y no reutilizar números existentes. Si el
checksum de una migración aplicada cambia, Flyway detiene el backend hasta
restaurar la migración original y ordenar las nuevas versiones.
No renumeres migraciones para insertar una funcionalidad entre versiones
existentes: asígnale el siguiente número libre y conserva los nombres y el
contenido de las migraciones ya publicadas.

Para que el catálogo permita subir imágenes o videos, configura en
`backend/.env` `APP_MEDIA_UPLOAD_URL`, `APP_MEDIA_PUBLIC_URL`,
`APP_MEDIA_USUARIO` y `APP_MEDIA_CLAVE`. El backend realiza la carga WebDAV; las
credenciales no se configuran en el frontend ni en la app móvil. Configura
`ARCHIVOS_LECTURA_URL` para conservar la lectura de archivos vinculados en el
almacenamiento SFTP anterior. El destino WebDAV debe ser alcanzable desde el
contenedor backend; la URL pública también debe ser alcanzable por el navegador.

Los **métodos de pago** que se aceptan se configuran con `PAGOS_METODOS_HABILITADOS` (por defecto
`EFECTIVO,TRANSFERENCIA`); la tarjeta se añade ahí cuando exista la pasarela de pagos.

El módulo de **delivery** calcula rutas con OpenRouteService desde el backend (`ORS_API_KEY`, `ORS_BASE_URL`,
`ORS_TIMEOUT_MS` en `backend/.env`); la clave no se expone a la web ni a la app. La app del cliente puede solicitar
una vista previa vial desde el checkout y el backend reutiliza la caché de rutas. Sin clave, o sin la ubicación del
restaurante configurada en el panel *Entregas*, los endpoints de rutas responden **503**. El recargo de
domicilio es fijo y se configura con `DELIVERY_RECARGO_DOMICILIO` (por defecto 1,50). El administrador define la
cobertura por radio o por zonas dibujadas en el panel *Entregas*, donde también puede desactivar los domicilios.
Cuántos pedidos puede tener un repartidor sin entregar antes de tomar otro se configura con `DELIVERY_MAX_ASIGNACIONES_ACTIVAS` (por
defecto 3).

### Migraciones recientes

Flyway las aplica solas al arrancar el backend. Antes de aplicarlas en una base con datos, haz un
respaldo (`database/backup.sh`) y, si puedes, pruébalas primero en una copia
(`database/restore.sh <dump> restaurante_prueba` y arranca el backend con `DB_NAME=restaurante_prueba`).

| Versión | Qué hace |
|---|---|
| `V21__zonas_de_mesas.sql` | Crea `catalogo.zonas`, convierte cada `mesas.ubicacion` en una zona y **elimina esa columna**. |
| `V22__rol_cocina_y_permisos_operacion.sql` | Crea el rol `COCINA` y concede permisos de operación a `COCINA` y `MESERO`. |
| `V23__mesas_ocupadas_backfill.sql` | Marca `OCUPADA` las mesas que ya tenían una cuenta abierta. |
| `V24__pedido_cliente_enviado_y_pin.sql` | Añade el estado `ENVIADO` y las columnas `pin_entrega` e `intentos_pin` a `comercial.pedidos_clientes`; pasa a `ENTREGADO` los domicilios que el repartidor ya entregó (seguían en `LISTO`) y genera un PIN a los domicilios en curso. Idempotente. |
| `V25__permiso_despachar.sql` | Crea el permiso `pedidos:despachar` y lo concede a `ADMIN`, `COCINA` y `MESERO`. |
| `V26__radio_cobertura.sql` | Añade `delivery.config_restaurante.radio_max_km` (nulo = sin límite, máximo 500). |
| `V37__cobertura_domicilio_zonas.sql` | Añade `tipo_cobertura` y `zonas_geojson` a `delivery.config_restaurante`. Migra radio existente a `RADIO` y radio nulo a `NO_CONFIGURADA` (no se permite domicilio sin zona válida configurada). |
| `V27__cobros_pedido_app.sql` | Crea `tesoreria.cobros_pedido_app`: el cobro de los pedidos de la app (uno por pedido; en caja o contra entrega). |
| `V28__permisos_rendiciones.sql` | Permisos `pagos:rendiciones` (`ADMIN`, `CAJERO`) y `pagos:rendiciones-ver` (`ADMIN`, `CAJERO`, `MESERO`). |
| `V29__rol_impresion.sql` | Crea el rol técnico `IMPRESION` con permiso `comandas:ver` y concede `comandas:reenviar` a `CAJERO`. |
| `V30__indice_numero_comanda.sql` | Añade un índice por `numero_comanda` para la búsqueda de comandas del agente de impresión. |
| `V31__indice_outbox_agregado.sql` | Añade un índice para consultar órdenes de impresión por tipo y agregado. |
| `V32__comandas_timestamps_cocina.sql` | Añade timestamps de inicio de preparación y fin, e índice de recepción de comandas para cocina/FIFO. |

Una migración ya aplicada no se edita: si hay que corregirla, se restaura la base desde el respaldo o se
crea una versión nueva.

## Observabilidad y tareas

Compose define healthchecks HTTP para backend y web. El backend expone Actuator según perfiles; producción documenta health/probes. Los scripts `database/backup.sh` y `restore.sh` requieren cliente PostgreSQL instalado y usan la configuración de entorno.

## Recuperación y operación pendiente

No se encontró procedimiento automatizado de respaldo remoto, RPO/RTO, rotación de secretos, alertas ni política de actualización/rollback. Acordarlos con operaciones antes de considerar el runbook completo.

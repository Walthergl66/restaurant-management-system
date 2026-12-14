# ODDD — Definición operativa

En este repositorio se usa ODDD como documento de diseño/definición operativa; no se encontró una expansión oficial de la sigla.

## Componentes en ejecución

Docker Compose levanta backend Spring y web Next.js. PostgreSQL es externo y se configura con `DB_*`. La aplicación móvil se distribuye/ejecuta aparte mediante Expo. Ver [guía de producción](despliegue.md).

Para dos instancias de backend, el gateway opcional de `gateway/` se despliega
por separado y proporciona failover HTTP para frontend y mobile. Configura sus
upstreams según la red de cada despliegue y ubica el gateway en un host
independiente de ambos backends. Consulta la [guía de gateway HA](gateway-ha.md).

Para presentar los flujos desde un equipo local se puede usar el
[panel `orquestacion/`](../../orquestacion/README.md). Sus rutas en `7071` para
la web y `2325` para Expo son independientes del gateway Caddy. Los
interruptores controlan entradas por cliente, y las acciones de energía operan
los contenedores Docker reales `restaurante-backend` y
`restaurante-backend-2`. Ambas réplicas acceden a la misma base configurada en
`backend/.env`. Es una herramienta de desarrollo y demostración, no una consola
para producción.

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
`backend/.env` `APP_MEDIA_UPLOAD_URL` (ruta WebDAV, p. ej. `http://<IP_TAILSCALE_VM>/upload`),
`APP_MEDIA_PUBLIC_URL` (ruta de lectura, p. ej. `http://<IP_TAILSCALE_VM>/media`),
`APP_MEDIA_USUARIO` y `APP_MEDIA_CLAVE`. El backend sube los archivos al servidor de
archivos propio (VM con nginx + WebDAV) por Tailscale; las credenciales no se
configuran en el frontend ni en la app móvil. nginx debe aceptar `PUT` y `DELETE` en la
ruta de subida y crear la carpeta `productos/` si no existe. Configura
`ARCHIVOS_LECTURA_URL` para conservar la lectura de los archivos vinculados por el
endpoint histórico `/api/v1/archivos/{id}/contenido`.

**Alcance de red:** tanto el backend (para subir) como cada navegador o teléfono que
muestre el catálogo (para leer `APP_MEDIA_PUBLIC_URL`) deben estar en la red Tailscale
de la VM. Un backend en Render no está en Tailscale, y un frontend servido por HTTPS
(Vercel) no carga imágenes `http://` (contenido mixto). Exponer la VM fuera de
Tailscale (HTTPS público, p. ej. Tailscale Funnel o un proxy) está pendiente de
decisión. Para comprobar la configuración, sube una imagen a un producto desde el
catálogo: la URL guardada debe empezar por `APP_MEDIA_PUBLIC_URL` y abrirse en el
navegador. Las imágenes ya guardadas con el dominio de R2 dejan de mostrarse si el
bucket se elimina; su migración está pendiente.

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
respaldo (pídelo a quien administra la BD; procedimiento pendiente de definir) y, si puedes, pruébalas primero en una copia
(arranca el backend con `DB_NAME` apuntando a esa copia).

| Versión | Qué hace |
|---|---|
| `V21__zonas_de_mesas.sql` | Crea `catalogo.zonas`, convierte cada `mesas.ubicacion` en una zona y **elimina esa columna**. |
| `V22__rol_cocina_y_permisos_operacion.sql` | Crea el rol `COCINA` y concede permisos de operación a `COCINA` y `MESERO`. |
| `V23__mesas_ocupadas_backfill.sql` | Marca `OCUPADA` las mesas que ya tenían una cuenta abierta. |
| `V24__pedido_cliente_enviado_y_pin.sql` | Añade el estado `ENVIADO` y las columnas `pin_entrega` e `intentos_pin` a `comercial.pedidos_clientes`; pasa a `ENTREGADO` los domicilios que el repartidor ya entregó (seguían en `LISTO`) y genera un PIN a los domicilios en curso. Idempotente. |
| `V25__permiso_despachar.sql` | Crea el permiso `pedidos:despachar` y lo concede a `ADMIN`, `COCINA` y `MESERO`. |
| `V26__radio_cobertura.sql` | Añade `delivery.config_restaurante.radio_max_km` (nulo = sin límite, máximo 500). |
| `V38__delivery_asignable_por_admin.sql` | Marca el rol `DELIVERY` como asignable por el administrador (`origen = 'ADMIN'`, sigue sin permisos personalizables): el auto-registro de repartidores se eliminó y el administrador crea sus cuentas. Cambia datos del esquema compartido: lo aplica Flyway al arrancar el primer backend con este código. |
| `V37__cobertura_domicilio_zonas.sql` | Añade `tipo_cobertura` y `zonas_geojson` a `delivery.config_restaurante`. Migra radio existente a `RADIO` y radio nulo a `NO_CONFIGURADA` (no se permite domicilio sin zona válida configurada). |
| `V27__cobros_pedido_app.sql` | Crea `tesoreria.cobros_pedido_app`: el cobro de los pedidos de la app (uno por pedido; en caja o contra entrega). |
| `V28__permisos_rendiciones.sql` | Permisos `pagos:rendiciones` (`ADMIN`, `CAJERO`) y `pagos:rendiciones-ver` (`ADMIN`, `CAJERO`, `MESERO`). |
| `V29__rol_impresion.sql` | Crea el rol técnico `IMPRESION` con permiso `comandas:ver` y concede `comandas:reenviar` a `CAJERO`. |
| `V30__indice_numero_comanda.sql` | Añade un índice por `numero_comanda` para la búsqueda de comandas del agente de impresión. |
| `V31__indice_outbox_agregado.sql` | Añade un índice para consultar órdenes de impresión por tipo y agregado. |
| `V32__comandas_timestamps_cocina.sql` | Añade timestamps de inicio de preparación y fin, e índice de recepción de comandas para cocina/FIFO. |
| `V39__pedidos_completado.sql` | Añade `entregado_at`, `cobrado_at` y `completado_at` a `operaciones.pedidos` (pedidos de mesa). |
| `V40__pedidos_clientes_completado.sql` | Añade las mismas columnas a `comercial.pedidos_clientes` (pedidos de la app). |
| `V41__ventas_dia.sql` | Crea `tesoreria.ventas_completadas` (una venta por pedido, única por origen y referencia) y `tesoreria.ventas_dia` (acumulado por día local). |
| `V42__ventas_backfill.sql` | Recalcula las ventas de los pedidos anteriores. Mesa: el cobro es el último pago de la cuenta; los pedidos **`LISTO`** de cuentas ya cobradas **pasan a `ENTREGADO`** en ese instante, y la entrega de los ya entregados sale de `updated_at`. App: la entrega sale de `actualizado_at`. Inserta las ventas y recalcula `ventas_dia`. |
| `V43__ventas_backfill_correcciones.sql` | Corrige V42: los domicilios en efectivo se fechan al cobrar (creación del cobro), no en la rendición a caja; los pedidos `ENTREGADO` sin `entregado_at` toman `updated_at`/`actualizado_at`; todo pedido vivo de una cuenta con pagos o con cobro de la app queda cobrado (así se completa al entregarse y ya no admite anulaciones); completa lo entregado y cobrado, guarda sus ventas y recalcula `ventas_dia` (borra los días que quedaron sin ventas). |
| `V44__completar_pedidos_de_mesa_cobrados.sql` | Cobrar una cuenta de mesa da por servidos sus pedidos: los ya cobrados que seguían en `CONFIRMADO`, `EN_PREPARACION` o `LISTO` pasan a `ENTREGADO` en el instante del cobro y se completan; guarda sus ventas y recalcula `ventas_dia`. |
| `V45__completar_pedidos_de_la_app_cobrados.sql` | Un pedido de la app cobrado cuenta como venta en el instante del cobro: completa los ya cobrados aunque no estén entregados, guarda sus ventas y recalcula `ventas_dia`. |
| `V46__ventas_no_cobradas.sql` | Agrega `no_cobrado_at` a `operaciones.pedidos` y `comercial.pedidos_clientes`: los pedidos que pasan un día sin cobrarse se marcan solos como no cobrados. |
| `V48__corregir_concepto_retiro_recaudacion.sql` | Corrige el concepto de los retiros de cierre ya guardados en `tesoreria.caja_movimientos`: `Retiro de recaudaci?n al cierre` pasa a `Retiro de recaudación al cierre`. Solo cambia el texto; montos y fechas quedan igual. |

V42 y V43 fechan las ventas con la zona **`America/Guayaquil` fija**, sin leer `APP_ZONA_HORARIA`: si el negocio
usa otra zona, revisa las ventas históricas. El instante de entrega de los pedidos anteriores es aproximado (la base no
lo guardaba): se usa la última actualización del pedido.

Una migración ya aplicada no se edita: si hay que corregirla, se restaura la base desde el respaldo o se
crea una versión nueva.

## Observabilidad y tareas

Compose define healthchecks HTTP para backend y web. El backend expone Actuator según perfiles; producción documenta health/probes.

### Sondas y correlación

| Sonda | Comprueba | Respuesta | Acción sugerida |
|---|---|---|---|
| `GET /api/health` | Que el proceso atiende HTTP; no consulta dependencias. | 200 `{"status":"UP","instance_id":…}` | Sin respuesta o tiempo agotado: reiniciar o retirar la instancia. |
| `GET /api/ready` | `SELECT 1` en PostgreSQL con límite `READY_TIMEOUT_MS` (2000 ms). | 200 `READY` o 503 `NOT_READY` con `checks.database=DOWN`, sin errores internos. | 503: no enviar tráfico a la instancia y revisar la base; no reiniciar el proceso. |

Ambas son públicas (solo `GET`) e incluyen `instance_id` (`INSTANCE_ID` o, si falta, el hostname) para
identificar la réplica que respondió detrás de un proxy.

Cada petición lleva un identificador `X-Correlation-ID`: se reutiliza el que envía el cliente o el
proxy si tiene de 8 a 64 caracteres `[A-Za-z0-9._-]`, y si no se genera un UUID. Se devuelve en la
respuesta y aparece en cada línea de log como `[cid=…]`. Al terminar cada petición bajo `/api/` se
registra `http method=… ruta=… estado=… duracion_ms=… instancia=…`; no se registran encabezados,
cuerpos ni parámetros. Las alertas sobre estas sondas siguen pendientes de definir con operaciones.

## Recuperación y operación pendiente

La caída de una réplica del backend tiene un procedimiento de detección, diagnóstico, recuperación y
prueba de extremo a extremo en el [manual de incidentes](manual-incidentes.md). En el laboratorio del
7 de diciembre de 2026 el gateway tardó unos 8 s en servir desde el secundario (hasta entonces, respuestas 502) y la réplica
restaurada volvió al servicio 24 s después de arrancarla. Son mediciones de laboratorio, no objetivos
acordados.

No se encontró procedimiento automatizado de respaldo remoto, RPO/RTO, rotación de secretos, alertas ni política de actualización/rollback. Acordarlos con operaciones antes de considerar el runbook completo.

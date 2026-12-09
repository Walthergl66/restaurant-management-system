# Entorno web: diseño, flujo, roles y páginas

Documento descriptivo del frontend web (`frontend/`) basado en la implementación actual del repositorio. Sirve como referencia de qué ofrece la web, cómo está organizada, qué roles la usan y qué páginas/funciones expone. Cuando un comportamiento no está definido en código o documentación verificada, se marca como **pendiente**.

Fuentes principales: `frontend/src/app/**`, `frontend/src/features/**`, `frontend/src/shared/**`, `frontend/package.json`, `frontend/next.config.ts`, `frontend/README.md`, `docs/producto/canales-y-roles.md`, `docs/producto/prd.md`, controladores/migraciones de seguridad en `backend/src/main/java/com/restaurante/usuarios/**` y `backend/src/main/resources/db/migration/**`.

## 1. Propósito y alcance

La web cubre dos usos principales:

- **Administración y caja** (`ADMIN`, `CAJERO`): supervisión/gestión operativa, cobros, caja, catálogo, usuarios, reportes, auditoría, entregas y control.
- **Operación de cocina** (`COCINA`, acceso administrativo opcional para `ADMIN`): entorno KDS dedicado en `/cocina` para gestionar comandas activas.

No es el canal para tomar pedidos ni operar reparto en piso; esas funciones están en la [aplicación móvil](../../mobile/README.md).

## 2. Stack y características técnicas

| Área | Implementación observada |
|---|---|
| Framework | Next.js 16.3.6, App Router (`frontend/package.json`, `frontend/src/app`). |
| UI | React 19.2.8, React DOM 19.2.8, TypeScript. |
| Estilos | Tailwind CSS v4, `@tailwindcss/postcss`, CSS global en `frontend/src/app/globals.css`, utilidades `clsx`/`tailwind-merge`/`class-variance-authority`, `tw-animate-css`, `lucide-react`. |
| Estado de servidor | TanStack React Query v5 (`frontend/src/shared/api/queryClient.ts`, hooks por feature). |
| Estado de sesión/UI | Zustand en `frontend/src/features/auth/store.ts`. |
| HTTP/API | Axios en `frontend/src/shared/api/client.ts`, base `/api/v1`, interceptores para bearer token, reintento 401 con refresh y cancelación por sesión obsoleta. |
| Proxy | `frontend/next.config.ts` reescribe `/api/:path*` hacia `BACKEND_URL` o `http://localhost:8080`; `output: 'standalone'`. |
| Recursos de desarrollo | `allowedDevOrigins` usa `NEXT_ALLOWED_DEV_ORIGINS` (hosts separados por comas) para permitir recursos como HMR cuando el navegador accede al servidor de desarrollo desde otro origen; la variable no publica el servidor ni cambia el proxy API. |
| Gráficas | Recharts en dashboard/reportes. |
| Mapas | Leaflet y `react-leaflet` para ubicación y cobertura de entregas. Geoman permite dibujar y editar zonas personalizadas. |
| Fechas | `date-fns` con locale español. |
| Notificaciones | React Hot Toast. |

## 3. Estructura y diseño

### 3.1 Organización modular

- `frontend/src/app/`: rutas App Router finas; reexportan pantallas de features.
- `frontend/src/features/<feature>/`: dominio/funcionalidad; superficie pública por `index.ts`.
- `frontend/src/shared/`: API, layout, UI, lib, tipos.

Convenciones: imports por barrel, sin fetching directo en componentes, estado servidor en React Query, sesión/UI en Zustand.

### 3.2 Layout administrativo

`frontend/src/app/(dashboard)/layout.tsx` usa `DashboardShell` (`frontend/src/shared/layout/DashboardShell.tsx`):

- Envuelve con `Providers` + `AuthGuard`.
- Renderiza `Sidebar`, `TopBar` y contenido principal.
- Sidebar y TopBar son tarjetas flotantes separadas (margen `--sidebar-gap`). La TopBar tiene una tarjeta solo con la hamburguesa del logo (`frontend/public/estacion-burger-icono.png`) y otra con el nombre “Estación Burger”, menú de cuenta y logout; no repite el título de la pantalla. En escritorio la tarjeta del logo toma el ancho que la barra ocupa en el flujo (`--brand-width`: riel en `automatica`, ancho completo en `fijada`).
- Modo de la barra lateral en escritorio (`useSidebarMode`, guardado en `localStorage` como `estacion-burger:sidebar-mode`): `automatica` (predeterminado; riel de 76 px que se despliega sobre el contenido con el cursor o el foco, sin moverlo) o `fijada` (siempre abierta; el `.sidebar-slot` reserva su ancho). Se cambia con el botón de pin al pie del `Sidebar` o en Cuenta → Configuración. De 681 a 900 px se usa el riel compacto y hasta 680 px el cajón móvil.
- Los shells comparten el arte cuadrado aprobado `frontend/public/estacion-burger-identidad.png`; la TopBar usa su recorte de la hamburguesa.
- La TopBar se superpone al contenido principal: el contenido comienza debajo de ella y se desplaza por detrás. Se oculta al bajar cuando el contenido ya superó la altura del encabezado (con 8 px de histéresis) y reaparece al subir o cerca del inicio. Como el área de scroll conserva su altura al alternar el encabezado, mostrarlo u ocultarlo no desplaza el contenido; el listener se registra sobre el contenedor cuando el shell autenticado se monta. La navegación lateral acompaña el espacio recuperado. Al abrir la navegación móvil permanece visible; cuando está oculta queda inerte. El panel lateral y su fondo se ajustan al espacio disponible y las transiciones respetan `prefers-reduced-motion`.

**Navegación administrativa** (`Sidebar.tsx`):
- Operación: Resumen, Pedidos, Comandas, Mesas.
- Entregas: Asignaciones, Repartidores, Cobertura.
- Caja y cobros: Cuentas, Cobros app, Caja.
- Administración: Productos y catálogo, Usuarios y roles.
- Control: Anulaciones, Reportes, Auditoría.
- Filtrado por permisos con `hasPermiso`.

### 3.3 Layout de cocina

`frontend/src/app/cocina/layout.tsx` usa el mismo `DashboardShell` que el resto de la web (misma barra lateral y TopBar, tema oscuro):

- En la barra lateral aparece el grupo **Cocina** con **Resumen** (`/cocina`) y **Comandas** (`/cocina/comandas`). El rol COCINA solo ve ese grupo; ADMIN lo ve junto a los demás; CAJERO no.
- `KitchenShell` ya no dibuja encabezado ni menú: solo envuelve el contenido de las pantallas de cocina.
- Las pantallas de cocina usan las variables de color del tema oscuro (`--surface`, `--border`, `--text`…) y no muestran ventas, caja ni reportes financieros.

### 3.4 Identidad visual

- El logo transparente aprobado `frontend/public/estacion-burger-identidad.png` unifica el acceso web, el TopBar administrativo, los shells de caja y cocina y el favicon.
- Panel administrativo: shell oscuro/carbón, acentos ámbar/magenta, superficies de trabajo crema.
- Cocina KDS: mismo tema oscuro de la app, tarjetas tipo ticket/comanda y pizarra operativa; cantidades, tiempos y observaciones en tipografía legible. No usa apariencia de dashboard financiero ni gráficas comerciales.
- Login: escritorio con panel de marca y formulario crema; móvil usa el mismo logo en una composición compacta. El arte es un logo transparente aislado; el diseño, los fondos y el formulario conservan la composición existente.

## 4. Autenticación, sesión y control de acceso

### 4.1 Login y ruta inicial

- `/login` (`LoginForm.tsx`) valida credenciales y llama `useAuthStore.login`.
- Tras login exitoso, redirige a `resolverRutaInicial(user)` (`shared/lib/rbac.ts`):
  - `ADMIN` → `/dashboard` (o ruta autorizada disponible).
  - `CAJERO` → `/caja` (o ruta operativa autorizada).
  - `COCINA` → `/cocina`.
- Si la URL de login incluye `next`, lo usa solo si es una ruta local y `puedeAccederRuta` autoriza ese destino para el usuario; si no, usa la ruta inicial por rol.
- Roles no web (`MESERO`, `DELIVERY`, `CLIENTE`) reciben mensaje de canal móvil y la sesión se revoca.
- Errores del login (`mensajeErrorLogin` en `LoginForm.tsx`), según el `type` del ProblemDetail: `no-autenticado` (401) → “Usuario o contraseña incorrectos”, nunca sesión expirada; `cuenta-inactiva` y `correo-no-verificado` (403) → detalle del backend; `rate-limit` (429) → esperar antes de reintentar; `validacion` (400) → errores de campo. Sin respuesta → sin conexión o tiempo agotado; un 5xx sin `type` del backend (p. ej. el proxy de Next con la API caída) o un 502/503/504 → servidor no disponible; un 5xx del backend → error del servidor. El aviso de sesión expirada queda solo para peticiones con una sesión ya iniciada.
- Si ya hay sesión autenticada en `/login`, se redirige a `next` si es local y está autorizada, o a la ruta inicial.

### 4.2 Sesión y guardas

- `AuthGuard` inicializa/sincroniza sesión, redirige anónimos a `/login?next=<ruta actual>`, muestra estados de comprobación/error y bloquea rutas no autorizadas por canal/rol/permiso usando `puedeAccederRuta`.
- Si `/auth/me` o la renovación de sesión responde **401**, el estado local y los datos privados en caché se limpian. Tras volver a iniciar sesión, se restaura la ruta solicitada solo si es local y sigue autorizada; en otro caso se usa la ruta inicial del rol.
- Los errores temporales de red o límite de consultas conservan el estado de reintento, con acciones para volver a comprobar la sesión o iniciar sesión manualmente.
- Durante la comprobación de sesión en `AuthGuard` o al resolver una sesión ya activa en el login, `SessionLoading` muestra un overlay centrado con una hamburguesa SVG (280 px; 210 px en pantallas angostas) que se arma de abajo hacia arriba —pan, carne, queso que se derrite, tomate, lechuga y pan con ajonjolí—, se asienta con un rebote, humea y se desarma en un ciclo de 3,6 s, sobre una sombra que crece con la pila; debajo, el mensaje “Preparando tu espacio…” y una barra de progreso. No muestra el logo. Con `prefers-reduced-motion` la hamburguesa queda armada y estática.
- `session.ts` maneja sesión en navegador, refresh, coordinación entre pestañas y revocación.
- `client.ts` agrega bearer token, reintenta 401 con refresh una vez y cancela respuestas obsoletas.
- Cambios de rol/permisos/estado desde administración invalidan sesiones anteriores (versión de sesión en JWT + revocación de refresh tokens). El usuario debe iniciar sesión nuevamente; el acceso se recalcula por rol vigente y permisos efectivos, no por canal de registro.

### 4.3 RBAC centralizado (frontend)

`frontend/src/shared/lib/rbac.ts` define:

- Roles humanos: `ADMIN`, `CAJERO`, `COCINA`, `MESERO`, `DELIVERY`, `CLIENTE`.
- Canales web habilitados: `ADMIN`, `CAJERO`, `COCINA`.
- Ruta inicial por rol y rutas candidatas.
- Política de rutas por prefijo (`PERMISOS_POR_RUTA`): roles permitidos y permisos requeridos.
- Identidades técnicas conocidas no asignables como personal (`IMPRESION`).

`permissions.ts` mantiene `hasPermiso` y `ROLES_ACCESO_TOTAL = ['ADMIN']`.

### 4.4 Backend

- Seguridad stateless JWT, CORS, headers, filtros de JWT y rate limit de login (`SecurityConfig.java`).
- Autorización por método con `@PreAuthorize`.
- Impresión de comandas: endpoints `/api/v1/comandas/impresion/*` requieren `comandas:ver` (o la clave de agente `X-Agente-Clave`, que solo vale en esos tres endpoints); reimpresión manual `comandas:reenviar`.
- UsuarioService rechaza asignación de roles técnicos/no asignables desde gestión de usuarios.

## 5. Roles y uso de la web

| Rol | Acceso web | Ruta inicial | Uso principal en web |
|---|---|---|---|
| ADMIN | Sí | `/dashboard` | Administración, supervisión, caja, reportes, auditoría, entregas; puede acceder a `/cocina` si tiene permisos. |
| CAJERO | Sí | `/caja` | Caja, cobros, cuentas, comprobantes/reportes/finanzas según permisos. |
| COCINA | Sí | `/cocina` | Tablero operativo KDS: comandas activas, preparación/listo, cancelaciones, filtro por área. |
| MESERO | No | - | Bloqueado en web; usa app móvil. |
| DELIVERY | No | - | Bloqueado en web; usa app móvil. |
| CLIENTE | No | - | Bloqueado en web; usa app móvil. |

## 6. Catálogo de páginas

### 6.1 Rutas administrativas `(dashboard)`

Protegidas por `DashboardShell` + `AuthGuard`. La autorización fina depende de política de ruta y permisos.

| Ruta | Pantalla | Qué ofrece | Control de acceso visible |
|---|---|---|---|
| `/dashboard` | `DashboardScreen` | Resumen operativo, ventas de hoy y de ayer (pedidos completados, `/ventas/dias`; $0.00 si no hay fila), caja y los dos pedidos más recientes de salón y de la app, las últimas 5 ventas diarias (con enlace a Reportes) y los 5 productos más vendidos. | Roles `ADMIN`,`CAJERO`. |
| `/pedidos` | `PedidosScreen` | Monitor de salón y app, con filtros por estado y búsqueda por código, mesa u origen; la insignia **Completado** (reutiliza el estilo de Entregado, contraste AA) reemplaza a Entregado cuando el pedido trae `completadoAt`. | `pedidos:ver`, roles admin/cajero. |
| `/pedidos/[codigo]` | `PedidoDetalle` | Detalle de un pedido de salón. | `pedidos:ver`, roles admin/cajero. |
| `/pedidos/app/[codigo]` | `PedidoDetalle` | Detalle web de un pedido de retiro o domicilio de la app. | `pedidos:ver`, roles admin/cajero. |
| `/comandas` | `ComandasScreen` | Monitor administrativo de comandas, reimpresión. | `comandas:ver`; reimprimir `comandas:reenviar`. |
| `/mesas` | `MesasScreen` | Gestión de mesas y zonas. | `mesas:gestionar`. |
| `/cuentas` | `CuentasScreen` | Cuentas abiertas/cerradas, cobro/cierre. | `cuentas:ver`. |
| `/cobros` | `CobrosScreen` | Cobros de pedidos app y rendiciones de repartidores. | `pagos:cobrar` / `pagos:rendiciones-ver` / `pagos:rendiciones`. |
| `/caja` | `CajaScreen` | Apertura, egresos, cierre, movimientos, historial. | `caja:movimientos`. |
| `/productos` | `ProductosScreen` | Catálogo: productos, categorías, áreas, extras. | `catalogo:ver`; mutaciones `catalogo:gestionar`. |
| `/usuarios` | `UsuariosScreen` | Usuarios y roles, asignación de roles humanos (incluye crear repartidores con celular), cambio de contraseña por el administrador, permisos por usuario. | `usuarios:ver`; operaciones reforzadas por backend. |
| `/anulaciones` | `AnulacionesScreen` | Solicitudes de anulación, aprobar/rechazar. | `anulaciones:solicitar`/`anulaciones:aprobar`. |
| `/reportes` | `ReportesScreen` | Reportes y finanzas por rango: KPI y gráfica de **Cobrado** (cobros), panel **Ventas por día** (pedidos completados, con detalle por día vía `/ventas/dias`) y top de productos. | `reportes:ver`. |
| `/entregas` | `EntregasScreen` | **Asignaciones**: pedidos listos para asignar, estados de reparto (filtro de lista por estado) y pendientes de confirmación del cliente. | `delivery:asignaciones-gestionar`. |
| `/entregas/repartidores` | `RepartidoresScreen` | Repartidores: habilitar o suspender. | `delivery:asignaciones-gestionar`; acciones `delivery:repartidores-gestionar`. |
| `/entregas/cobertura` | `CoberturaScreen` | Ubicación del restaurante y cobertura a domicilio (apagada, radio o zonas) en un mapa grande con herramientas flotantes y un solo **Guardar**. | `delivery:config-gestionar`. |
| `/auditoria` | `AuditoriaScreen` | Consulta de auditoría con filtros. | `auditoria:ver`. |

### 6.2 Rutas operativas de cocina

| Ruta | Pantalla | Qué ofrece | Control de acceso visible |
|---|---|---|---|
| `/cocina` | `KitchenResumenScreen` | Resumen operativo: pizarra “En la cocina” (pendientes, en preparación, listas, atrasadas cuando el tiempo es verificable), comandas activas ordenadas por FIFO con acción permitida, pedidos listos para salir con espera, estado simple por canal (salón/domicilio/retiro). | Roles `COCINA`,`ADMIN`; permiso `comandas:ver`; acciones por `pedidos:estado-preparacion` y `pedidos:estado-listo`. |
| `/cocina/comandas` | `KitchenScreen` | Tablero KDS con columnas Pendientes/En preparación/Listas, orden FIFO determinista, filtros internos por tipo de pedido y área, indicador FIFO, contador de activas, última actualización, actualización manual y pantalla completa. Cada tarjeta muestra tipo de pedido, origen, hora real de recepción, temporizadores, urgencia, cantidades, extras, ingredientes removidos, observaciones, área y acción autorizada. | Roles `COCINA`,`ADMIN`; permiso `comandas:ver`; acciones por `pedidos:estado-preparacion` y `pedidos:estado-listo`. |

## 7. Flujos principales

### 7.1 Acceso

1. Usuario entra a `/login`.
2. Credenciales válidas + rol web habilitado → ruta `next` local y autorizada, si existe; de lo contrario, ruta inicial por rol.
3. Rol no web → mensaje y revocación de sesión.
4. Sesión activa en `/login` → ruta `next` autorizada, si existe, o ruta inicial por rol.
5. Sesión caducada o revocada → se limpia localmente y se vuelve a `/login?next=<ruta actual>`; tras autenticar, solo se recupera el destino si es local y el usuario tiene permiso.

### 7.2 Cocina

1. COCINA inicia sesión en web y entra a `/cocina` (Resumen).
2. Desde Resumen puede revisar pizarra operativa, comandas activas FIFO y pedidos listos para salir; puede iniciar preparación/marcar lista cuando la regla de negocio y permisos lo permiten.
3. En `/cocina/comandas` opera el tablero KDS por columnas (Pendientes, En preparación, Listas), con filtros internos por tipo y área.
4. El tablero consulta comandas activas y se actualiza periódicamente (polling React Query cada 5 s) y al recuperar foco.
5. Mutaciones invalidan consultas; ante error/conflicto se refresca y se informa. Las acciones se deshabilitan cuando no hay conexión confiable.
6. Cambios realizados desde móvil son visibles al siguiente refresco/poll.

### 7.3 Administración/caja

1. ADMIN/CAJERO acceden al panel según permisos.
2. Monitorean pedidos/comandas, gestionan cuentas/caja/cobros.
3. ADMIN gestiona catálogo, usuarios, entregas, reportes, auditoría.
4. Comandas administrativas son monitor; operación de cocina se hace en `/cocina`.

## 8. Cocina: FIFO, tiempos, tipos y reglas operativas

### 8.1 Navegación y rutas

- `/cocina`: Resumen operativo (vista rápida).
- `/cocina/comandas`: tablero KDS operativo.
- `/comandas`: monitor administrativo (no es la pantalla operativa de cocina).
- Política centralizada en `frontend/src/shared/lib/rbac.ts`.

### 8.2 Sistema FIFO

- Orden determinista por **hora real de recepción** (`createdAt` de comanda), de más antigua a más reciente.
- Criterio secundario estable: `id` de comanda cuando el timestamp es igual.
- Se aplica a Pendientes, En preparación y Listas; se mantiene tras polling y filtros.
- Indicador visible: **“Orden FIFO · Más antiguas primero”**.
- Si no hay timestamp verificable, la UI muestra “Hora no disponible / Posición FIFO no verificable” y no simula posición FIFO.
- FIFO es guía operativa visual; no se bloquea preparación simultánea ni atención de distintas áreas cuando la regla de negocio actual lo permite.

### 8.3 Origen real de timestamps

- `createdAt`: fecha de creación de la comanda (`AuditableEntity.createdAt`), expuesta en `ComandaResponse.createdAt`. Representa la recepción/creación real de la comanda en cocina.
- `iniciadoPreparacionAt`: se registra en backend al pasar a `EN_PREPARACION` (primera transición real); null si no disponible.
- `listoAt`: se registra en backend al pasar a `LISTO`; null si no disponible.
- Migración no destructiva: `backend/src/main/resources/db/migration/V32__comandas_timestamps_cocina.sql` agrega columnas `iniciado_preparacion_at` y `listo_at`. No se inventan fechas históricas.
- La UI no usa hora de carga/polling/login/navegador como hora de recepción.

### 8.4 Tipos de pedido y colores

| Tipo | Color | Icono | Etiqueta | Información |
|---|---|---|---|---|
| Salón | Ámbar `#f5a623` / `#b45309` en UI | Cubiertos/mesa | Servir en salón | Mesa |
| Domicilio | Azul `#2563eb` | Moto/reparto | Domicilio | Código de pedido |
| Retiro | Violeta `#7c3aed` | Bolsa | Retiro en local | Código de pedido |

- No se usa rojo para tipo de pedido; rojo se reserva para alertas/cancelaciones.
- No se depende solo del color: siempre hay etiqueta textual e icono.
- Filtros internos en Comandas: Todas, Salón, Domicilio, Retiro. No rompen FIFO.

### 8.5 Temporizadores y umbrales (provisionales)

Configuración centralizada en `frontend/src/features/cocina/lib/kitchenConfig.ts`. **Pendientes de confirmación por el restaurante**:

| Umbral | Valor provisional |
|---|---|
| Aviso de preparación | 10 min |
| Retraso de preparación | 15 min |
| Aviso de espera después de LISTO | 5 min |
| Retraso después de LISTO | 10 min |

- Verde/neutro: en tiempo. Ámbar: próximo al límite. Rojo: excedido. Gris: tiempo no disponible.
- Se muestra hora real de recepción, tiempo total, tiempo en preparación y espera en LISTO cuando hay datos.
- Temporizadores se actualizan localmente cada 30 s; el polling de comandas se mantiene en 5 s.

### 8.6 Preparación lista vs pedido servido

- `LISTO` significa preparación completada en cocina.
- La UI diferencia salida por origen: “Lista para servir”, “Lista para retirar”, “Lista para despacho”.
- No se asume que LISTO fue servido/entregado sin evidencia de dominio. El flujo de entrega/servicio depende del estado del pedido y roles correspondientes.
- La cocina no recibe permisos de cobro, cambio de precios ni confirmaciones de entrega ajenas a su rol.

### 8.7 Permisos y sincronización

- Rutas cocina: `COCINA` y `ADMIN` con `comandas:ver`.
- Acciones: `pedidos:estado-preparacion` (iniciar), `pedidos:estado-listo` (marcar lista/enterado cancelación).
- CAJERO no recibe permisos adicionales de cocina.
- Polling 5 s, refetch al recuperar foco, invalidación tras mutaciones, manejo de errores/conflictos con refresco, conservación de últimos datos válidos ante fallo temporal, acciones deshabilitadas con conexión no confiable, limpieza de intervalos al desmontar.
- Backend mantiene autorización definitiva (`@PreAuthorize`) y bloqueo optimista/concurrencia en comandas.

### 8.8 Pruebas

- Frontend: `cd frontend && npx tsc --noEmit && npm run lint && npm run build`.
- Backend: `cd backend && .\mvnw.cmd -DskipTests compile` y pruebas unitarias focalizadas `.\mvnw.cmd "-Dtest=ComandaTest,ComandaServiceOrigenTest" test`.
- Pruebas de integración/Testcontainers requieren Docker.
- Verificación visual manual recomendada en `/cocina` y `/cocina/comandas` con estados pendientes/en preparación/listos, filtros, pantalla completa, desconexión/recuperación y responsive.

### 8.9 Observaciones y pendientes

- **Comandas históricas sin timestamps de preparación/listo**: pueden quedar en null; la UI muestra “tiempo no disponible”.
- **Servido/entregado real**: el DTO de comanda no expone confirmación de entrega/servicio del pedido; se evita afirmarlo.
- **Umbrales provisionales**: pendientes de validación por operación del restaurante.
- **Identidad técnica de impresión**: el rol `IMPRESION` existe (V29) pero no se asigna desde el panel. El agente (`print-agent/`) se autentica con una clave propia (`AGENTE_IMPRESION_CLAVE`, encabezado `X-Agente-Clave`) válida solo para los tres endpoints de impresión; no hay cuenta ni sesión.
- **Pruebas completas de backend/E2E navegador**: no ejecutadas completamente en este entorno; ver reporte final.

## 9. Referencias

- [Canales y roles](../producto/canales-y-roles.md)
- [Frontend README](../../frontend/README.md)
- [API](../api/README.md)
- [Aplicación móvil](../../mobile/README.md)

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
| Gráficas | Recharts en dashboard/reportes. |
| Mapas | Leaflet y `react-leaflet` para entregas/ubicación. |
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
- Sidebar colapsable/responsive; TopBar con marca, subtítulo por ruta, menú de cuenta y logout.

**Navegación administrativa** (`Sidebar.tsx`):
- Operación: Resumen, Pedidos, Comandas, Mesas, Entregas.
- Caja y cobros: Cuentas, Cobros app, Caja.
- Administración: Productos y catálogo, Usuarios y roles.
- Control: Anulaciones, Reportes, Auditoría.
- Filtrado por permisos con `hasPermiso`.

### 3.3 Layout de cocina

`frontend/src/app/cocina/layout.tsx` es independiente del DashboardShell:

- Usa `Providers` + `AuthGuard`.
- Renderiza `KitchenScreen` con `KitchenShell` propio.
- Header con logo, área de cocina, usuario, indicador de conexión, última actualización, reloj, pantalla completa y cerrar sesión.
- No muestra sidebar administrativo, ventas, caja, reportes financieros, usuarios ni configuración administrativa.

### 3.4 Identidad visual

- Panel administrativo: shell oscuro/carbón, acentos ámbar/magenta, superficies de trabajo crema.
- Cocina KDS: fondo carbón/negro, acentos ámbar, estados verde/rojo, tarjetas de alta legibilidad, botones grandes para táctil, cantidades destacadas.
- Login: composición propia con fondo de marca y formulario crema.

## 4. Autenticación, sesión y control de acceso

### 4.1 Login y ruta inicial

- `/login` (`LoginForm.tsx`) valida credenciales y llama `useAuthStore.login`.
- Tras login exitoso, redirige a `resolverRutaInicial(user)` (`shared/lib/rbac.ts`):
  - `ADMIN` → `/dashboard` (o ruta autorizada disponible).
  - `CAJERO` → `/caja` (o ruta operativa autorizada).
  - `COCINA` → `/cocina`.
- Roles no web (`MESERO`, `DELIVERY`, `CLIENTE`) reciben mensaje de canal móvil y la sesión se revoca.
- Si ya hay sesión autenticada en `/login`, se redirige a la ruta inicial.

### 4.2 Sesión y guardas

- `AuthGuard` inicializa/sincroniza sesión, redirige anónimos a `/login`, muestra estados de comprobación/error, y bloquea rutas no autorizadas por canal/rol/permiso usando `puedeAccederRuta`.
- `session.ts` maneja sesión en navegador, refresh, coordinación entre pestañas y revocación.
- `client.ts` agrega bearer token, reintenta 401 con refresh una vez y cancela respuestas obsoletas.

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
- Impresión de comandas: endpoints `/api/v1/comandas/impresion/*` requieren `comandas:ver`; reimpresión manual `comandas:reenviar`.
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
| `/dashboard` | `DashboardScreen` | Resumen operativo, ventas, caja, pedidos recientes. | Roles `ADMIN`,`CAJERO`. |
| `/pedidos` | `PedidosScreen` | Monitor de pedidos, filtros, tabla. | `pedidos:ver`, roles admin/cajero. |
| `/pedidos/[codigo]` | `PedidoDetalle` | Detalle de pedido. | `pedidos:ver`, roles admin/cajero. |
| `/comandas` | `ComandasScreen` | Monitor administrativo de comandas, reimpresión. | `comandas:ver`; reimprimir `comandas:reenviar`. |
| `/mesas` | `MesasScreen` | Gestión de mesas y zonas. | `mesas:gestionar`. |
| `/cuentas` | `CuentasScreen` | Cuentas abiertas/cerradas, cobro/cierre. | `cuentas:ver`. |
| `/cobros` | `CobrosScreen` | Cobros de pedidos app y rendiciones de repartidores. | `pagos:cobrar` / `pagos:rendiciones-ver` / `pagos:rendiciones`. |
| `/caja` | `CajaScreen` | Apertura, egresos, cierre, movimientos, historial. | `caja:movimientos`. |
| `/productos` | `ProductosScreen` | Catálogo: productos, categorías, áreas, extras. | `catalogo:ver`; mutaciones `catalogo:gestionar`. |
| `/usuarios` | `UsuariosScreen` | Usuarios y roles, asignación de roles humanos, permisos por usuario. | `usuarios:ver`; operaciones reforzadas por backend. |
| `/anulaciones` | `AnulacionesScreen` | Solicitudes de anulación, aprobar/rechazar. | `anulaciones:solicitar`/`anulaciones:aprobar`. |
| `/reportes` | `ReportesScreen` | Reportes y finanzas por rango. | `reportes:ver`. |
| `/entregas` | `EntregasScreen` | Ubicación/zona, repartidores, asignaciones, seguimiento, confirmaciones. | `delivery:asignaciones-gestionar` y permisos delivery específicos. |
| `/auditoria` | `AuditoriaScreen` | Consulta de auditoría con filtros. | `auditoria:ver`. |

### 6.2 Ruta operativa de cocina

| Ruta | Pantalla | Qué ofrece | Control de acceso visible |
|---|---|---|---|
| `/cocina` | `KitchenScreen` | KDS con columnas Pendientes/En preparación/Listas, detalle de ítems, extras, ingredientes removidos, observaciones, filtro por área, reloj, última actualización, pantalla completa, acciones de preparación/listo/enterado cancelación. | Roles `COCINA`,`ADMIN`; permiso `comandas:ver`; acciones por `pedidos:estado-preparacion` y `pedidos:estado-listo`. |

## 7. Flujos principales

### 7.1 Acceso

1. Usuario entra a `/login`.
2. Credenciales válidas + rol web habilitado → redirección a ruta inicial por rol.
3. Rol no web → mensaje y revocación de sesión.
4. Sesión activa en `/login` → redirección a ruta inicial.

### 7.2 Cocina

1. COCINA inicia sesión en web y entra a `/cocina`.
2. El tablero consulta comandas activas y se actualiza periódicamente (polling React Query).
3. COCINA puede iniciar preparación, marcar lista o dar enterado en cancelaciones según estado real.
4. Mutaciones invalidan consultas; ante error/conflicto se refresca y se informa.
5. Cambios realizados desde móvil son visibles al siguiente refresco/poll.

### 7.3 Administración/caja

1. ADMIN/CAJERO acceden al panel según permisos.
2. Monitorean pedidos/comandas, gestionan cuentas/caja/cobros.
3. ADMIN gestiona catálogo, usuarios, entregas, reportes, auditoría.
4. Comandas administrativas son monitor; operación de cocina se hace en `/cocina`.

## 8. Observaciones y pendientes

- **DTO de comandas sin timestamp de creación**: la UI de cocina no inventa hora/tiempo transcurrido; muestra “tiempo no disponible” hasta que el backend exponga el dato.
- **Guardas UI y backend**: hay control central en frontend, pero la autorización definitiva sigue en backend. Mantener `@PreAuthorize` en toda operación sensible.
- **Identidad técnica de impresión**: no se encontró rol `IMPRESION` en migraciones actuales ni agente en repo; existe dependencia externa potencial por endpoints de impresión. Se agregó defensa backend para no asignar roles técnicos.
- **Pruebas completas de backend**: compilación backend verificada con `-DskipTests`; ejecución completa de tests puede requerir entorno con Docker/Testcontainers.
- **Rediseño visual admin**: no realizado; solo preparación/organización funcional mínima.

## 9. Referencias

- [Canales y roles](../producto/canales-y-roles.md)
- [Frontend README](../../frontend/README.md)
- [API](../api/README.md)
- [Aplicación móvil](../../mobile/README.md)

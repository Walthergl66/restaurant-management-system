# Frontend — Sistema de Gestión de Restaurante

Aplicación web desarrollada en **Next.js 16** con **React 19**, **TypeScript** y **Tailwind CSS**, diseñada para la **administración y la caja** del restaurante y para la **operación de cocina** en un entorno web dedicado: mesas y zonas, monitoreo de pedidos y comandas, caja, cuentas, anulaciones, reportes, usuarios, catálogo y tablero KDS de cocina. El mesero y el repartidor trabajan desde la [aplicación móvil](../mobile/README.md); la cocina puede operar desde web (`/cocina`) o móvil.

El frontend se ejecuta directamente en el entorno de desarrollo del cliente con Node.js y se comunica con la API REST del backend en `http://localhost:8080`.

---

## 🛠️ Stack Tecnológico

- **Framework:** Next.js 16 (App Router)
- **UI & Estado:** React 19, Zustand (estado global), TanStack React Query (caché y sincronización de datos)
- **Estilos:** Tailwind CSS v4, Lucide React (iconografía)
- **Cliente HTTP:** Axios (con rewrites de `/api/*` hacia el backend en `next.config.ts`)
- **Visualización:** Recharts (reportes y métricas)
- **Notificaciones:** React Hot Toast

---

## 📁 Estructura del Proyecto

La arquitectura es **modular por feature**. Cada dominio de negocio vive en
`src/features/<feature>/` y expone su superficie pública solo a través de su barrel
`index.ts`. El código transversal (cliente HTTP, layout, UI, utilidades) vive en
`src/shared/`. Las rutas de Next.js son finas: solo montan la pantalla de la feature.

```
frontend/
├── src/
│   ├── app/                      # Rutas de Next.js (App Router) — solo montan pantallas
│   │   ├── (dashboard)/          # Vistas protegidas (layout con Sidebar/TopBar + AuthGuard)
│   │   │   ├── anulaciones/      # Aprobación y consulta de anulaciones
│   │   │   ├── auditoria/        # Registro de eventos auditables
│   │   │   ├── caja/             # Apertura, movimientos y cierre de caja
│   │   │   ├── comandas/         # Monitor de comandas (solo lectura; reimprimir)
│   │   │   ├── cobros/           # Cobros de pedidos de la app y rendición del efectivo de repartidores
│   │   │   ├── cuentas/          # Consulta y cierre de cuentas
│   │   │   ├── dashboard/        # Resumen general del turno
│   │   │   ├── mesas/            # Mesas y zonas del restaurante (alta, edición, orden)
│   │   │   ├── pedidos/          # Monitor de pedidos (solo lectura)
│   │   │   ├── productos/        # Catálogo de productos y categorías
│   │   │   ├── reportes/         # Reportes financieros y ventas
│   │   │   └── usuarios/         # Gestión de usuarios y roles
│   │   └── login/                # Autenticación y obtención de JWT
│   ├── features/                 # Módulos de dominio (uno por feature)
│   │   └── <feature>/            # p. ej. pedidos, catalogo, auth, caja...
│   │       ├── index.ts          # Barrel: ÚNICA superficie pública del módulo
│   │       ├── api.ts            # Llamadas HTTP tipadas (axios, vía shared/api)
│   │       ├── hooks.ts          # Hooks de TanStack Query / mutaciones
│   │       ├── types.ts          # Tipos del dominio de la feature
│   │       ├── components/       # Pantallas y componentes de la feature
│   │       └── lib/              # Utilidades internas (opcional)
│   └── shared/                   # Código transversal, sin dependencia de features*
│       ├── api/                  # Cliente axios, queryClient
│       ├── layout/               # Providers, Sidebar, TopBar
│       ├── ui/                    # Componentes UI reutilizables (Logo...)
│       ├── lib/                   # Utilidades (permisos, formato...)
│       └── types/                 # Tipos comunes
├── next.config.ts                # Configuración de proxy/rewrites hacia backend
└── package.json                  # Dependencias y scripts npm
```

### Reglas de la arquitectura

- **Imports entre módulos solo por el barrel.** Entre features (y desde `app/`) se
  importa desde `@/features/<feature>`, nunca desde rutas profundas como
  `@/features/<feature>/components/...` o `.../api`.
- **Rutas finas.** Los archivos de `app/` reexportan la pantalla del barrel, p. ej.
  `export { DashboardScreen as default } from '@/features/dashboard'`.
- **Estado separado.** El estado de servidor va en TanStack Query (hooks por feature);
  el estado de UI/sesión va en Zustand (p. ej. `features/auth/store.ts`). Nunca se
  duplica la respuesta del servidor en un store.
- **Sin fetching en componentes.** Los componentes consumen hooks/API de su feature,
  nunca el cliente HTTP directo.

\* `shared/layout/Sidebar` y `TopBar` leen la sesión desde `@/features/auth` (única
excepción documentada de la dirección `shared → feature`).

### Mesas y zonas

La pantalla **Mesas** (permiso `mesas:gestionar`) administra el salón en dos niveles:

- **Zonas del restaurante** (Salón, Terraza, Patio…): un panel permite crear, renombrar, **subir o
  bajar** (el orden es el que ve el mesero en la app) y eliminar zonas. Una zona con mesas, o la
  única que queda, no se puede eliminar y el botón explica el motivo.
- **Mesas:** el modal de mesa elige la zona de una lista, con la opción "+ Nueva zona…". La lista se
  muestra **agrupada por zona**, en el orden definido.
- **Código visible:** el número `1` se presenta como `M01`; `12` como `M12`. La tarjeta y el
  formulario muestran una vista previa del código, sin cambiar el `id` persistente ni el campo
  `numero` de la API. Pedidos, cuentas y dashboards usan el mismo código. En pedidos, la web
  resuelve `mesaId` contra el catálogo; si todavía no puede resolverlo, indica `Mesa (ID n)`.
- **Alta y edición:** al crear se propone el primer número libre entre 1 y 99. La búsqueda incluye
  mesas deshabilitadas, porque su número sigue reservado. El formulario señala duplicados antes
  de guardar; si la mesa está deshabilitada, indica que debe habilitarse en la lista. Acepta
  enteros de 1 a 99 y capacidad de 1 a 50 personas. Las mesas anteriores con números mayores
  que 99 siguen siendo editables si conservan su número; para renumerarlas se elige 1 a 99.
- **Persistencia:** deshabilitar una mesa no la borra ni libera su número o ID. Un duplicado que
  llegue a la API, por ejemplo por una edición concurrente, recibe un conflicto `409`.

La lógica pura de zonas está en `features/mesas/zonas.ts`; el formato y la sugerencia de códigos
están en `shared/lib/mesaCode.ts`. Se prueban con
`node --test src/features/mesas/zonas.test.mjs src/shared/lib/mesaCode.test.mjs`.

El código de pedido (por ejemplo `MOB-MX8NVKVWVGV85G`) se muestra abreviado a sus últimos 6 caracteres
(`#VGV85G`) con `codigoCorto` de `shared/lib/codigoPedido.ts`; es solo visual: rutas, API y búsqueda
usan el código completo. Prueba: `node --test src/shared/lib/codigoPedido.test.mjs`.
Los endpoints están en la [API](../docs/api/README.md).

### Dashboard operativo

El dashboard combina los pedidos recientes con el estado y apertura inicial de la
caja del turno, métricas de ventas y métodos de pago, una gráfica de ventas de los
últimos siete días y los productos más vendidos. Los pedidos enlazan a su detalle;
los accesos de operación llevan a pedidos y caja. Muestra los dos pedidos más
recientes por fecha de creación, ordenados de más nuevo a más antiguo. Combina pedidos
de salón con pedidos de retiro y domicilio, e incluye estados como `ENTREGADO`,
`ENVIADO` y `ANULADO`; en pedidos de la app no se muestran borradores. El origen se
identifica como mesa, Retiro o Domicilio y el detalle abre la ruta correspondiente.
"Ventas de hoy", "Ayer", "Ventas realizadas" y el ticket promedio salen de las
ventas diarias de pedidos completados (`GET /ventas/dias`, hooks `useVentasHoy` y
`useVentasAyer`, fecha local); un día sin ventas se muestra en $0.00 / 0. Los métodos de
pago y los favoritos siguen saliendo de `/reportes/ventas` (cobros).
Los datos se obtienen mediante hooks de reportes, pedidos y caja. Cada bloque maneja
su propia carga, error y reintento, así que un fallo en una consulta no oculta los datos de las demás. Los
estados vacíos se conservan y la autorización por permisos que envuelve la pantalla
se mantiene.
En anchos de hasta 1150 px, las tarjetas operativas y analíticas pasan a una columna
y las métricas se organizan en dos columnas para mantener espacio legible junto a la
navegación lateral.

El encabezado del área autenticada son dos tarjetas flotantes separadas del borde y
entre sí: una contiene solo la hamburguesa del logo (`public/estacion-burger-icono.png`,
recortada del logo aprobado) y la otra el nombre “Estación Burger” en la marca
tipográfica y el menú de cuenta. No repite el nombre de la pantalla, porque cada pantalla
ya muestra su propio título. En escritorio, la tarjeta
del logo mide lo mismo que la barra lateral en el flujo: el riel de 76 px en modo
automática (también mientras la barra se despliega con el cursor, para que el encabezado
no se mueva) y el ancho completo al fijarla.
El logo transparente aprobado de `public/estacion-burger-identidad.png` es el logo común
del acceso, los shells de caja y cocina y la animación de comprobación
de sesión; también genera el favicon. La app Expo incluye la misma imagen aprobada
en `mobile/assets/estacion-burger-identidad.png` para sus accesos, encabezados e
iconografía de aplicación.
Debajo, la navegación lateral
agrupa accesos por Operación, Administración y Control con iconos y etiquetas; no
repite el logo y conserva el filtrado por permisos. El espacio de trabajo compacta
su composición en pantallas pequeñas. En escritorio amplio, el encabezado limita el
espacio de sus zonas y trunca texto largo para ayudar a evitar solapamientos entre el
nombre y el menú de cuenta. En el dashboard, los
pedidos recientes se presentan como tickets visuales y los bloques de operación y
estadísticas usan iconografía para facilitar su lectura rápida.
La altura del encabezado usa límites fluidos: en escritorio amplio varía entre 104 y
128 px según el ancho; entre 901 y 1300 px mide 104 px, en tablet de 681 a 900 px
mide 88 px y en móvil conserva 82 px. El título y los controles de cuenta reducen su
escala para mantener el encabezado compacto; el logo usa casi toda la altura
disponible para permanecer reconocible.
El menú de cuenta ofrece perfil, configuración y cierre de sesión. «Mi perfil» abre una ventana (`shared/layout/PerfilModal`) con nombre, usuario y rol, y un formulario para cambiar la contraseña propia (actual + nueva + confirmación, política de 8+ caracteres con minúscula, mayúscula, número y símbolo) disponible para todas las cuentas; al guardar, el backend cierra todas las sesiones y se vuelve al login. En Configuración se
elige el modo de la barra lateral en escritorio. El
encabezado y los controles de cuenta están disponibles en todas las rutas autenticadas;
Escape cierra el menú y devuelve el foco al control que lo abre.
El encabezado se superpone al contenido: la página comienza debajo de él y se desplaza
por detrás. Al bajar se oculta cuando el contenido ya superó su altura; vuelve al
desplazarse hacia arriba o al acercarse al inicio. Mostrarlo u ocultarlo no cambia la
altura del área de desplazamiento, así que el contenido no salta ni se mueve al
recuperarlo. La navegación lateral acompaña el espacio recuperado. Si se abre la
navegación móvil, el encabezado permanece visible. Mientras está oculto no acepta
interacción, y su transición se desactiva cuando el sistema solicita movimiento reducido.

La navegación lateral es una tarjeta flotante separada del encabezado y del borde de la
ventana; cuando el encabezado se oculta, sube hasta el borde superior. El ítem activo
lleva una franja naranja. Por encima de 900 px el usuario elige uno de dos modos, que se
guarda en el navegador (`localStorage`, clave `estacion-burger:sidebar-mode`) y se
sincroniza entre pestañas:

- **Automática** (predeterminado): columna de iconos de 76 px; al acercar el cursor o
  llevar el foco de teclado se despliega sobre el contenido sin desplazarlo, y al alejarse
  vuelve a plegarse.
- **Fijada**: siempre abierta con etiquetas; el contenido se ajusta a su ancho.

El modo se cambia con el botón “Fijar barra / Soltar barra” al pie de la barra o desde
Cuenta → Configuración. Entre 681 y 900 px se muestra directamente la columna compacta. Hasta
680 px la barra queda fuera del área visible y el botón de menú del encabezado abre
un panel superpuesto con las etiquetas; se cierra al elegir una ruta, tocar el fondo
oscurecido o pulsar Escape. El panel móvil aparece debajo del encabezado y permite
desplazarse por todas las secciones.

### Identidad visual del área autenticada

Las rutas protegidas comparten el shell carbón con navegación ámbar y acentos
magenta. Las superficies de trabajo, tarjetas, formularios y tablas usan una paleta
crema con texto oscuro; los títulos principales llevan tipografía manuscrita y
subrayado ámbar. Los estados mantienen colores semánticos con tonos legibles sobre
crema, y los avisos y estados vacíos siguen el mismo tratamiento de superficie.
Todo texto cumple contraste WCAG AA (4.5:1, o 3:1 en texto grande) contra su fondo real.
Los títulos y descripciones de sección que van directo sobre el fondo carbón, fuera de una
tarjeta, usan las clases `section-title`, `section-hint` y `section-accent`, que en el shell
toman tonos claros; no deben usar `var(--text)` ni `var(--muted)`, que son oscuros para
las superficies crema. Sobre crema o blanco, rojos, fucsias, naranjas y morados usan sus
variantes oscuras (por ejemplo `#b42318`, `#b8004f`, `#8a5300`, `#6b3fc9`).
Las barras de filtros van en una sola fila que pasa a la siguiente línea solo cuando no
hay espacio: en Productos, el buscador, la categoría, el estado y “Nuevo producto”
(en Categorías, Áreas y Extras, el contador, el buscador y la acción); en Usuarios, las
pestañas y el filtro de rol; en el historial de caja, las pestañas, el buscador y el
rango de fechas. En móvil los selectores comparten fila cuando caben.
El monitor de comandas conserva su distinción entre pendientes, en preparación y listos mediante
acentos por estado dentro de paneles crema. El login mantiene su composición propia.

### Adaptación responsive de operaciones

El espacio autenticado ajusta su shell por ancho de pantalla: por encima de 900 px
la barra lateral se expande al pasar el cursor o el foco y se repliega al salir; entre
681 y 900 px se compacta a iconos, y hasta 680 px se convierte en un panel
desplegable desde el encabezado. El contenido usa márgenes fluidos.
Las columnas de comandas y reportes se apilan en vistas estrechas; los KPI de
mesas y comandas se reorganizan, y los formularios de los modales apilan
sus campos en móvil. Las tablas conservan sus columnas y permiten desplazamiento
horizontal dentro de su contenedor cuando el ancho disponible no basta.

### Acceso web

La pantalla de acceso acepta correo o nombre de usuario y contraseña. En escritorio
conserva la composición dividida y el fondo fotográfico del pase
(`public/login-brand-background.png`), con el logo transparente de Estación Burger
superpuesto como elemento independiente, junto a un formulario en tono crema con
título manuscrito, campos claros y acción ámbar. En móvil muestra el mismo logo dentro
de la composición compacta existente; el fondo y el formulario conservan su diseño.
En pantallas de hasta 680 px muestra el formulario compacto con el mismo arte; hasta
380 px reduce los márgenes. El acceso incluye control para mostrar u ocultar la contraseña, recuperación
que indica contactar a un administrador y mensajes en línea para campos incompletos
o errores de autenticación. Los campos y botones muestran foco de teclado; los controles
de contraseña y recuperación tienen áreas táctiles amplias.
Mientras se comprueba la sesión, tanto en rutas protegidas como al abrir el login con
una sesión activa, aparece una pantalla centrada con una hamburguesa grande que se
arma de abajo hacia arriba (pan, carne, queso, tomate, lechuga y pan), se asienta y humea, el texto “Preparando tu espacio…” y una barra de progreso. El overlay no
muestra el logo. Cuando el sistema solicita movimiento reducido, la animación se
presenta de forma estática.

**Quién puede entrar.** La web permite `ADMIN`, `CAJERO` y `COCINA`. `ADMIN` y `CAJERO` usan el panel administrativo; `COCINA` entra a `/cocina` (KDS). Una cuenta de mesero, repartidor o cliente que inicia sesión recibe el aviso "Esta cuenta usa la aplicación móvil. Ingresa desde la app." y su sesión se revoca; si ya tenía una sesión abierta, se cierra al cargar la web y se avisa en el login. Es un candado de interfaz con política centralizada en `shared/lib/rbac.ts` y `features/auth/acceso.ts`; la API sigue validando los permisos de cada operación *(pendiente: bloqueo por canal también en backend)*.

Si la sesión caduca o el servidor la rechaza con 401, la web limpia la sesión local y
redirige al login guardando la ruta solicitada. Después de autenticarse, vuelve a esa
ruta solo si es local y el rol tiene permiso; en caso contrario abre la ruta inicial
del rol. Si la validación falla por un problema temporal de conexión o límite de
consultas, permite reintentar sin descartar la sesión.

El formulario de login indica qué falló realmente: usuario o contraseña incorrectos (401,
nunca "sesión expirada"), cuenta desactivada o correo sin verificar (403, con el motivo del
backend), demasiados intentos (429), datos inválidos (400), sin conexión o tiempo agotado,
servidor no disponible (API caída o 502/503/504) o error interno del servidor.

### Pedidos y comandas en la web

- **Pedidos** (`/pedidos`): monitor de solo lectura de salón y app, ordenado por fecha de creación. Admite filtros por estado y búsqueda por código, mesa u origen. Para salón consulta también el estado `ANULADO`. Para retiro y domicilio usa el [monitor de la API](../docs/api/README.md#monitor-administrativo-de-pedidos-de-la-app), que excluye borradores. Cada fila abre el detalle web correspondiente (`/pedidos/[codigo]` o `/pedidos/app/[codigo]`).
- **Comandas** (`/comandas`): monitor administrativo con pendientes, en preparación y listas recientes (`GET /comandas?activas=true`), origen, cancelaciones y reimpresión con `comandas:reenviar`. Cada tarjeta muestra el estado de impresión (`impresion`): **"No se imprimió"** si falló y **"Imprimiendo…"** mientras está en cola; tras reimprimir, la lista se actualiza.
- **Cocina** (`/cocina`): entorno operativo KDS independiente para roles autorizados (`COCINA`, `ADMIN`). Permite iniciar preparación, marcar lista, dar enterado en cancelaciones, filtrar por área y actualización casi en tiempo real por polling.
- **Cuentas:** se consultan y se cobran en **efectivo o transferencia** (la pantalla de cobro ofrece solo los métodos
  que el backend tiene habilitados; la tarjeta queda para la pasarela de pagos); las adiciones a una cuenta las
  hace el mesero desde su app.
  Cada cuenta indica **quién la atendió** (el mesero que la abrió; campo `atendidoPor`).
- **Cobros de la app** (`/cobros`, permisos `pagos:cobrar` y `pagos:rendiciones-ver`): el cajero ve los pedidos de la
  app por cobrar en caja (retiros y domicilios con transferencia sin verificar) y los cobra eligiendo el método
  (la transferencia pide referencia; el efectivo de un domicilio no se ofrece porque lo cobra el repartidor); el importe sale del pedido. Debajo, el **efectivo por rendir** de cada repartidor
  (lo que cobró contra entrega): el cajero lo marca recibido con `pagos:rendiciones` (si el monto difiere, indica el
  motivo) y entra a la caja abierta. El mesero lo ve en solo lectura.
- **Mesas:** además de las zonas, cada mesa muestra su estado de servicio (Libre u Ocupada).
- **Resumen** (`/dashboard`): panel de ventas para quien tiene el permiso `reportes:ver`.
- **Reportes** (`/reportes`): el KPI de cobros se llama **Cobrado** (suma de cobros, de `/reportes/ventas`) y la
  gráfica **Cobrado por día**. El panel **Ventas por día** lista, para el rango elegido, fecha, total, mesa, app y
  número de pedidos completados (`GET /ventas/dias`); al pulsar un día se abren sus pedidos
  (`GET /ventas/dias/{fecha}`: origen, código, monto y hora de completado).
- **Pedidos** (`/pedidos`): un pedido con `completadoAt` (cobrado y entregado) muestra la insignia **Completado**
  en lugar de **Entregado**; el filtro por estado no cambia.

---

### Entregas (administrador)

**Entregas** es un grupo propio de la barra lateral con tres pantallas (permiso base `delivery:asignaciones-gestionar`):

| Pantalla | Qué permite |
|---|---|
| **Asignaciones** (`/entregas`) | **En la bolsa de repartidores**: domicilios `LISTO` o `ENVIADO` sin repartidor. Los repartidores habilitados los toman desde su app apenas están listos; el administrador puede asignarlos a mano (uno a uno o en lote) como respaldo. **Estados de reparto**: seguimiento con filtro de lista por estado; **Reasignar** solo en `ASIGNADA` (una entrega fallida deja el pedido libre y reaparece por asignar); **Restablecer PIN** en `ASIGNADA` y `EN_RUTA` (el administrador no ve el PIN). **Pendientes de confirmación del cliente**: resolver con motivo (queda auditado). |
| **Repartidores** (`/entregas/repartidores`) | Ver los repartidores y **habilitarlos o suspenderlos** (la suspensión pide confirmación y se rechaza si tiene entregas activas). Requiere `delivery:repartidores-gestionar` para actuar. |
| **Cobertura** (`/entregas/cobertura`) | Ubicación del restaurante y zona de domicilios. Requiere `delivery:config-gestionar`. |

**Cobertura** tiene un panel de tres pasos a la izquierda y el mapa a la derecha:

1. **Restaurante**: escribe la dirección y pulsa la lupa para ubicarla (geocodificación con ORS); si no se encuentra, marca el punto en el mapa. El pin de hamburguesa se puede arrastrar con la herramienta *Mover el restaurante*.
2. **Cobertura**: *Apagada* (sin domicilios), *Radio* (km en línea recta desde el restaurante) o *Zonas*.
3. **Zonas dibujadas** (solo en *Zonas*): lista numerada con su color y área aproximada, y *Quitar todas*.

Las herramientas están sobre el mapa, cada una con su nombre: *Dibujar*, *Editar*, *Mover* y *Quitar* (en *Zonas*), *Ubicar local* y *Probar*. Al elegir *Zonas* sin ninguna dibujada, el mapa queda listo para dibujar la primera. En *Radio* el campo muestra los kilómetros con la unidad **KM** resaltada. Arriba se muestra la instrucción de la herramienta activa y abajo el resultado de la prueba. Un único **Guardar** publica primero la ubicación y luego la cobertura; **Descartar** vuelve a lo guardado. Las zonas no tienen nombre propio: se muestran como *Zona 1, Zona 2…* en el orden en que se guardan.

El mapa (`MapaSelectorUbicacion`) usa Leaflet, React Leaflet y Geoman. Las zonas se guardan como GeoJSON mediante la [API de cobertura](../docs/api/README.md#zona-de-cobertura-a-domicilio).

## 🚀 Puesta en Marcha

### 1. Requisitos Previos

- **Node.js**: v20+ o v24+ LTS
- **npm** (o yarn / pnpm)
- **Backend**: debe estar corriendo en `http://localhost:8080` (vía Docker o `run-backend.sh`)

### 2. Configurar Variables de Entorno

Copia el archivo de ejemplo a `frontend/.env`:

```bash
cp .env.example .env
```

Contenido de `frontend/.env`:

```env
# Dirección del backend Spring Boot
BACKEND_URL=http://localhost:8080

# Opcional: hosts de origen permitidos para recursos de desarrollo de Next.js
# Sin protocolo ni puerto; admite varios separados por comas.
# NEXT_ALLOWED_DEV_ORIGINS=100.102.255.118
```

Si abres el servidor de desarrollo desde otra PC por Tailscale y Next.js bloquea
el recurso de recarga en caliente (`/_next/hmr`), agrega a
`NEXT_ALLOWED_DEV_ORIGINS` la IP Tailscale o el hostname desde el que accedes,
sin `http://`, `https://` ni puerto. Se admiten varios hosts separados por
comas. Reinicia `npm run dev` para cargar la configuración. Esta opción permite
el origen para recursos de desarrollo; la conectividad de red al servidor debe
estar configurada por separado.

### 3. Instalar Dependencias

```bash
npm install
```

### 4. Ejecutar en Modo Desarrollo

```bash
npm run dev
```

La aplicación estará disponible en [http://localhost:3000](http://localhost:3000).

### Ejecutar con Docker Compose

Desde la raíz, carga de forma explícita las variables de los componentes:
`docker compose --env-file backend/.env --env-file frontend/.env up --build -d`.
La web queda en `http://localhost:7070`; cambia `FRONTEND_PORT` en
`frontend/.env` si necesitas otro puerto. Para ejecución local, `BACKEND_URL`
en `frontend/.env` define el destino del rewrite. En Compose el destino interno
se configura por defecto como `http://backend:8080`; puedes definir
`FRONTEND_BACKEND_URL` en el archivo de entorno de Compose para dirigir el
rewrite al gateway HA. El proxy `/api/*` usa el servicio `backend` por defecto
dentro de Compose o `FRONTEND_BACKEND_URL` cuando se define. El servicio usa la
etapa `dev` de `frontend/Dockerfile`, monta `frontend/` dentro del contenedor y
conserva `node_modules` y `.next` en volúmenes Docker. Los cambios de código se
reflejan con la recarga de Next.js; al cambiar dependencias, ejecuta
`docker compose exec frontend npm ci` y reinicia el servicio frontend.

La etapa `runtime` del mismo Dockerfile genera la imagen de producción
(`output: 'standalone'`). El destino del rewrite `/api/*` se fija al construirla
con el argumento `BACKEND_URL`, no al arrancarla. La imagen define
`HOSTNAME=0.0.0.0` para que `server.js` escuche también en `localhost`; sin esa
variable, Docker la rellena con el id del contenedor, el servidor solo atiende
en la IP de la red y un healthcheck contra `http://localhost:3000` falla aunque
la web funcione.

Para conectar este frontend a dos backends mediante el gateway, sigue la
[guía de gateway HA](../docs/operacion/gateway-ha.md). `FRONTEND_BACKEND_URL`
debe ser alcanzable desde el contenedor frontend y contiene solo el origen, sin
`/api`.

---

## 📜 Scripts Disponibles

- `npm run dev`: Inicia el servidor de desarrollo con hot reload en el puerto 3000.
- `npm run build`: Compila la aplicación para producción.
- `npm run start`: Inicia el servidor de producción compilado.
- `npm run lint`: Ejecuta el linter ESLint para comprobar estándares de código.

---

## 🔗 Comunicación con el Backend

El frontend utiliza la directiva `rewrites` en `next.config.ts`:

- Todas las peticiones al path `/api/*` son redirigidas automáticamente a `${BACKEND_URL}/api/*`.
- Esto evita problemas de CORS durante el desarrollo y unifica los endpoints bajo el mismo dominio de origen en el navegador.

En el catálogo, la imagen o video seleccionado se envía como `multipart/form-data`
a `POST /api/v1/productos/{id}/imagen` después de guardar el producto. El
almacenamiento (servidor de archivos propio por WebDAV, en una VM de Tailscale) y sus
credenciales se configuran únicamente en el backend; para ver las imágenes, el navegador
debe alcanzar `APP_MEDIA_PUBLIC_URL` (estar en la red Tailscale).
Consulta el contrato en [`docs/api/README.md`](../docs/api/README.md).

## Repartidores desde Usuarios y Roles

No hay auto-registro de repartidores: el administrador los crea en **Usuarios y Roles → Nuevo usuario** eligiendo el
rol *Repartidor* (el celular es obligatorio). La cuenta nace habilitada y se la entrega al repartidor. En la lista de
usuarios, el botón de la llave (**Cambiar contraseña**) fija una contraseña nueva y cierra las sesiones abiertas de esa
cuenta. El repartidor también puede recuperar su contraseña por correo; las demás cuentas del personal deben contactar al administrador. Desactivar la cuenta le corta el acceso por completo (para una
renuncia); suspender (panel Entregas) es la opción temporal.

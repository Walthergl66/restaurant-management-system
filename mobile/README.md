# Estación Burger — App móvil

App móvil (Expo SDK 58 + React Native + Expo Router) del
sistema de gestión de restaurante. Consume la API REST del
backend (`/api/v1`) según sus contratos; las pantallas móviles
se adaptan a esa API y no acceden directamente a la base de datos.

## Estructura modular

Misma organización que el frontend web: **`features/` + `shared/`**, cada
feature con un barrel (`index.ts`) como única superficie pública, rutas
`app/` finas y los imports con el alias `@/` (mapea a `src/`).

```
src/
├── app/                        # Expo Router (cada archivo = ruta fina)
│   ├── (tabs)/                 # Menú, Carrito y Pedidos
│   ├── (waiter)/               # Mesero: Stack con las pestañas (panel) Mesas, Cocina y Listos, y encima el armado de pedido y el producto
│   ├── (kitchen)/              # Cocina (rol COCINA): pestañas Comandas y Mostrador
│   ├── checkout.tsx            # Flujo de pedido idempotente
│   ├── profile.tsx             # Perfil del cliente, abierto desde el encabezado
│   ├── login.tsx               # Auth
│   └── product/[id].tsx        # Detalle (reexport del barrel del feature)
├── components/                 # UI compartida (Header, Cards, ChipTabs, ui/* incl. QuantityStepper, `dialogo.ts` y `DialogoConfirmacion.tsx`)
├── config/
│   └── environment.ts          # API_BASE_URL (ver "Conexión")
├── shared/                     # Infraestructura transversal, sin negocio
│   ├── hooks/useSondeo.ts      # Sondeo periódico mientras la pantalla está enfocada
│   ├── api/apiClient.ts        # Único boundary HTTP + inyección JWT
│   ├── api/apiError.ts         # ApiError ← ProblemDetail (RFC 7807)
│   ├── api/mensajesError.ts    # Traduce errores de la API a texto para el usuario (sin jerga técnica)
│   └── storage/authStorage.ts  # Sesión en AsyncStorage
├── features/                   # Módulos por capacidad (cada uno con barrel)
│   ├── auth/                   # index.ts · api.ts · AuthContext · types · PerfilSheet
│   ├── menu/                   # index.ts · api.ts · components/ProductoScreen
│   ├── pedidos/                # index.ts · api.ts · idempotencia · estadoSocket
│   ├── carrito/                # index.ts · CartContext (estado local) · types
│   ├── clientes/               # index.ts · api.ts · types
│   ├── cocina/                 # index.ts · api.ts · agrupar · components/CocinaScreen
│   ├── mostrador/              # index.ts · api.ts · unir · components/PedidosListosScreen
│   └── mesero/                 # index.ts · api.ts · zonas · geometriaMesa · components/*
└── theme/                      # colores y tipografía
```

Reglas:
- Cada feature expone su API pública por `index.ts` (barrel). Cruzarlo
  se hace **siempre** por el barrel, nunca por una ruta interna.
- Imports internos con el alias `@/` (mapea a `src/`), p. ej.
  `@/shared/api/apiClient` o `@/features/menu`.
- Las rutas `app/` son finas: montan la pantalla del feature
  (`export { ProductoScreen as default } from '@/features/menu'`).
- La UI **nunca** hace `fetch` directo: todo pasa por
  `shared/api/apiClient.ts`.
- El boundary HTTP de cada feature vive en `features/<x>/api.ts`
  (antes `*Service.ts`).
- Los tipos viven junto al feature y nombran al DTO/SPI del
  backend que representan (ej. `PedidoCliente` = `PedidoClienteSPI`).
- El carrito es estado local; se envía al backend solo en el
  checkout.

## Conexión al backend

### Acceso móvil

El login usa un fondo oscuro con el saludo «Bienvenido» en arco sobre el logo (imagen `assets/bienvenido-arco.png` en letra Kaushan Script y el naranja de la hamburguesa); debajo va una tarjeta gris con campos crema que se marcan en naranja al escribir, y da acceso a ayuda, recuperación y registro. Los errores de acceso se muestran como ventanas emergentes centradas que se cierran a los 3 segundos. Login, registro, recuperación y los encabezados general, de cliente, mesero y repartidor usan el logo transparente aprobado `assets/estacion-burger-identidad.png`, el mismo arte de marca que se incluye en la aplicación web como `frontend/public/estacion-burger-identidad.png`. El registro mantiene el fondo gris y un panel crema. Admite correo o usuario y contraseña. El registro de clientes se organiza en dos pasos: datos personales y datos de acceso; al finalizar dirige a la verificación de correo. La recuperación por correo está disponible para clientes y repartidores activos; las cuentas de otros roles reciben la indicación de contactar al administrador. La solicitud pide únicamente el correo electrónico y valida su formato. El flujo solicita un código numérico de 6 dígitos y lo muestra en seis casillas; al entrar o volver al paso de verificación el campo se enfoca automáticamente, y tocar cualquiera de las casillas también enfoca la entrada. Si el backend no encuentra una cuenta para ese correo, muestra la misma alerta centrada del login, que se cierra a los 3 segundos, y conserva el formulario para corregirlo. Una cuenta elegible continúa al paso de verificación; tras validar el código puede ingresar la nueva contraseña y confirmarla. La verificación no consume el código; el restablecimiento lo vuelve a validar y lo consume una sola vez. La flecha vuelve al paso anterior o al inicio de sesión si no hay historial. Los formularios muestran errores y el botón indica la carga durante la solicitud.

Los envíos de códigos de verificación y recuperación muestran un temporizador local y mantienen su cuenta aproximada en el dispositivo: un minuto entre envíos y una pausa de 15 minutos tras el tercero. También se cuenta el primer código enviado al registrar la cuenta. El backend conserva el límite definitivo por cuenta y tipo, compartido entre dispositivos; la espera local orienta la interfaz y no reemplaza la respuesta de la API.

`app.json` usa ese mismo archivo para el icono de la app, el foreground del icono adaptativo Android, el favicon web y la imagen de splash. El splash presenta la imagen en modo `contain`, con ancho de 200 px y fondo `#0A0A0A`; Android también usa ese color como fondo del icono adaptativo.

Los formularios con campos editables se desplazan con el teclado abierto: en Android la ventana usa `resize` y las pantallas ajustan su altura; en iOS se aplica el desplazamiento con `KeyboardAvoidingView`. Las áreas de formulario permanecen desplazables y no ocultan el campo enfocado ni descartan el teclado al arrastrar la pantalla.

Copia `mobile/.env.example` a `mobile/.env`. En Expo Go, la IP del servidor se detecta automáticamente, así que no hace falta definir la URL. Para builds standalone configura `EXPO_PUBLIC_API_URL` con una dirección accesible desde el teléfono. `EXPO_PUBLIC_MAPBOX_TOKEN` se usa para mapas; es un valor público que queda dentro de la app. No pongas secretos del backend en el móvil.

La URL base se resuelve así (en orden):

1. `EXPO_PUBLIC_API_URL` en `mobile/.env` (variable de entorno, al bundlear)
2. Host del dev server de Expo (`hostUri`, en desarrollo) → la IP del PC
3. `extra.apiUrl` de `app.json` (builds sin dev server)
4. `http://localhost:8080/api/v1` (default)

El punto 2 permite que Expo Go en un teléfono use la IP del equipo que
sirve el bundle. Para que se aplique, `EXPO_PUBLIC_API_URL` debe estar
vacía o no definida; un valor como `http://localhost:8080/api/v1`
sobrescribe la detección y en un teléfono apunta al propio teléfono.
La detección también presupone que el teléfono puede alcanzar esa IP en
la red local. Si Expo está en modo túnel, el backend corre en otra
máquina, o el teléfono está en otra red, configura una URL accesible
desde el dispositivo.

```bash
# Copia mobile/.env.example a mobile/.env y deja EXPO_PUBLIC_API_URL vacía.
# Teléfono y backend en la PC que sirve Expo, en la misma red: la IP se detecta.
# Si el backend está en otra máquina/puerto, usa una URL alcanzable desde el teléfono:
EXPO_PUBLIC_API_URL=http://192.168.2.100:8080/api/v1 npx expo start

# Emulador Android: Expo hace `adb reverse` solo del 8081 (bundle),
# así que el 8080 del backend hay que mapearlo aparte:
adb reverse tcp:8080 tcp:8080
npx expo start --android
```

### Cómo escanear el QR (y por qué a veces abre el navegador)

El QR que imprime `npx expo start` **no** contiene la app: contiene la
página intermedia `http://<IP-del-PC>:8081/_expo/loading`, que decide
en qué runtime abrir el proyecto. Por eso la cámara del teléfono la
abre en el **navegador** — es el comportamiento esperado.

Dos formas de llegar a la app:

1. Escanear con la cámara → se abre el navegador → pulsar
   **"Open in Expo Go"** → la app arranca con `exp://<IP>:8081`.
2. Escanear desde **dentro de la app Expo Go** (su lector de QR), que
   salta el navegador y abre directo.

> **No instales `expo-dev-client` en este proyecto.** En cuanto aparece
> en `package.json`, el CLI de Expo entra en modo "development build",
> la página intermedia deja de mostrarse y el QR pasa a contener una
> URL `http://localhost:8081` (no `exp://`), que en el teléfono apunta
> al propio teléfono: el navegador abre y no carga nada. Este proyecto
> se depura con Expo Go; una development build requiere `eas build` o
> `npx expo run:android` (Android SDK + JDK 17).

Requisitos: backend arriba en `:8080` y PostgreSQL accesible. El servidor de base de datos es externo; en desarrollo puedes iniciar backend y web desde la raíz con `docker compose --env-file backend/.env --env-file frontend/.env up --build -d`.

Si la app corre en el teléfono pero sigue sin conectar, confirma que el
backend responde en el equipo que lo ejecuta, que el teléfono puede
alcanzar ese equipo por la red local y que el firewall permite el puerto
`8080/tcp`. `localhost` en el teléfono no sirve para llegar al backend
de la PC. El comando `firewall-cmd` aplica a Linux; en Windows revisa las
reglas de Firewall de Windows para permitir conexiones entrantes al puerto
8080.

Builds standalone (APK/IPA): no hay dev server; define `EXPO_PUBLIC_API_URL`
en `mobile/.env` con una URL accesible desde el teléfono, o configura `extra.apiUrl`
en `app.json`. El token Mapbox puede definirse como `EXPO_PUBLIC_MAPBOX_TOKEN`
en el mismo archivo; es configuración pública incluida en el cliente. No pongas
secretos del backend en el entorno móvil.

Para generar el APK en la nube usa EAS Build con el perfil `preview` de
`eas.json`, que ya apunta a la API de Render:
`npx eas-cli@latest build -p android --profile preview`. El token Mapbox del
build se toma de la variable `EXPO_PUBLIC_MAPBOX_TOKEN` del proyecto en EAS.
Detalles en [despliegue](../docs/operacion/despliegue.md#app-móvil-apk-con-eas-build).

Si la app móvil debe tolerar la caída de una de dos instancias backend, apunta
`EXPO_PUBLIC_API_URL` al origen HTTPS del gateway más `/api/v1`. El gateway
realiza la selección del backend; la app móvil mantiene una sola URL. Consulta
la [guía del gateway HA](../docs/operacion/gateway-ha.md).


## Pantallas del cliente

El cliente dispone de tres pestañas: Menú, Carrito y Pedidos. El perfil es una pantalla principal que se abre desde el botón superior y permite volver al menú; consulta `GET /clientes/perfil` para mostrar nombre, cédula y teléfono, y usa los datos de sesión para el correo y el rol. El menú muestra categorías y productos reales y destaca uno en una tarjeta horizontal compacta. Al tocar la tarjeta o `Ver detalle` se abre la ruta de producto exclusiva del cliente, con imagen ampliada sin recortar, descripción disponible, extras y selector de cantidad; si no hay descripción registrada, la ficha lo indica. El botón `+` agrega una unidad directamente al carrito sin abrir el detalle. El carrito conserva cantidades, extras y los ingredientes retirados y permite continuar al checkout.

## Pantalla del mesero

El mesero (permiso `pedidos:crear`) entra directamente a su grupo de rutas `(waiter)`. El grupo es un **Stack** que contiene las pestañas (`(panel)`: Mesas, Cocina, Listos y, con permiso, Efectivo) y, por encima de ellas, el armado del pedido (`mesa/[id]`) y la personalización de un producto (`product/[id]`). Estas dos pantallas no son pestañas ocultas: en iPhone (Expo Go) el navegador de pestañas activaba `mesa/[id]` pero nunca la dibujaba y devolvía al usuario a Mesas, así que el mesero no podía tomar pedidos.

1. **Mesas.** La cabecera muestra el logo vigente, un resumen del turno y el acceso al perfil. Las
   mesas se agrupan en zonas en el orden que define el administrador; un resumen cuenta las mesas
   libres, ocupadas y reservadas de la zona activa, y un mosaico compacto muestra el estado real que
   entrega el backend. Se actualiza cada 30 s y con *pull to refresh*. Una mesa ocupada sigue
   siendo seleccionable: el pedido se suma a su cuenta. El panel de perfil muestra nombre, correo,
   rol y **Cerrar sesión**.
2. **Pedido · Mesa N.** Pestañas de categoría, lista de productos con stepper −/+ (agrega sin
   personalización) y chevron para elegir extras e ingredientes. Una barra inferior muestra
   "N productos seleccionados · Ver pedido".
3. **Resumen.** Hoja inferior con las líneas (editar, duplicar, eliminar), notas, total y
   **Confirmar y enviar a cocina**. Si falla algún paso del envío, el borrador se cancela para no
   dejar un pedido abierto que bloquee el cobro de la mesa. Al salir con productos sin enviar se pide
   confirmación.

Todo el mobile está en TypeScript, incluida la configuración de Expo (`app.config.ts`) y los tests;
`tsconfig.json` tiene `allowJs: false`. La lógica pura se prueba con los `*.test.ts` junto a cada
módulo (por ejemplo `src/features/mesero/zonas.test.ts`, `geometriaMesa.test.ts` y `enviarPedido.test.ts`),
que Node 22.18+ ejecuta directamente sin compilar:

```powershell
npm test            # node --test sobre src/**/*.test.ts y tests/**/*.test.ts
npm run typecheck   # tsc de la app y de tsconfig.node.json (tests y app.config.ts)
```

Los tests y `app.config.ts` corren en Node, así que tienen su propio `tsconfig.node.json` con los tipos de
Node; la app no los ve. Los datos de prueba que solo rellenan algunos campos usan `parcial<T>()`
(`src/test/parcial.ts`).

El código de pedido que genera la app (`MOB-` + hora + aleatorio, en `features/pedidos/idempotencia.ts`) se
muestra abreviado a sus últimos 6 caracteres con `codigoCorto` (`shared/codigoPedido.ts`, prueba en
`shared/codigoPedido.test.ts`). Es solo visual: el backend, las rutas y la comanda usan el código completo.

## Pantalla de inicio según el usuario

Al iniciar sesión, el grupo de rutas se decide **por permiso** (no por nombre de rol), con esta prioridad:

| Prioridad | Permiso | Grupo |
|---|---|---|
| 1 | `delivery:mis-entregas` | `(delivery)` — repartidor |
| 2 | `pedidos:crear` | `(waiter)` — mesero |
| 3 | `pedidos:estado-preparacion` | `(kitchen)` — cocina |
| 4 | cualquier otro | `(tabs)` — cliente |

El mesero también tiene permisos de cocina, por eso el orden: va a su pantalla y desde ella accede a la
pestaña Cocina. Quien tenga rol `COCINA` (sin `pedidos:crear`) entra directo a la pantalla de cocina. Quien
esté en el grupo de otro tipo de usuario es redirigido al suyo.

### Cuentas de la web y cambios de la cuenta en caliente

- **Solo cuentas móviles.** La app es para cliente, mesero, cocina y repartidor (`puedeUsarMovil` en
  `src/features/auth/sesionCuenta.ts`). Un administrador o cajero que inicia sesión recibe el aviso *«Tu cuenta
  ahora se usa desde el panel web»* y su sesión se revoca en el acto.
- **Verificación periódica.** Con la sesión abierta, la app consulta `GET /auth/me` cada 15 s y al volver al
  primer plano. Si el administrador cambió el **rol o los permisos**, el backend rechaza el acceso viejo, la app
  renueva la sesión (`/auth/me` sí se renueva tras un 401) y lleva al usuario a su nueva pantalla **sin volver a
  iniciar sesión**, aunque esté en el perfil o el checkout. Si el rol nuevo es de la web, cierra la sesión con aviso.
- **Desactivada o sesión revocada.** Si el backend rechaza la renovación, la app vuelve al login y muestra el motivo
  en una alerta: *«Tu cuenta fue desactivada…»* (detalle `El usuario está desactivado`) o *«Tu sesión terminó…»*.
  También ocurre al abrir la app con una sesión guardada que ya no vale.

## Pantalla de cocina

Muestra las comandas de `GET /comandas?activas=true` y se actualiza cada 8 s y con *pull to refresh*; al llegar
comandas pendientes nuevas vibra brevemente.

- **Filtro por área** de preparación (Todas, Cocina, Barra…) y pestañas **Pendientes / Preparando / Listos**
  con su contador. En la pestaña del mesero, la cabecera también resume cuántas comandas están pendientes.
- Cada tarjeta destaca mesa u origen, estado, área y código del pedido; muestra las líneas con extras,
  ingredientes removidos y observaciones.
- Acciones: **Preparar**, **Listo** (desde Pendiente encadena preparación y listo) y **Enterado** para las
  comandas de **cancelación** (aviso de que una anulación aprobada cambia lo que se preparaba), que se muestran
  primero y en rojo.
- Si una acción falla (por ejemplo, sin conexión) se avisa y la tarjeta no cambia: el backend es la fuente de verdad.
- La pantalla es la misma para el rol COCINA (con perfil y cierre de sesión) y para la pestaña Cocina del
  mesero.

## Mostrador: entrega de pedidos listos

Pantalla compartida donde se entrega lo que cocina ya dejó listo. Se llama **Listos** en la app del mesero y
**Mostrador** en la de cocina, y se actualiza cada 15 s y con *pull to refresh*.

| Quién | Qué ve |
|---|---|
| Mesero | Pedidos de **sus mesas** listos (botón *Entregar a la mesa*), pedidos de la app para **retirar** listos (*Entregar al cliente*) y **domicilios** listos (solo informativos). |
| Cocina | Pedidos de la app para **retirar** (*Entregar al cliente*) y **domicilios** listos (solo informativos). |

- Cada tarjeta muestra el código, "Mesa N", "Retiro · nombre" o "Domicilio · nombre" y las líneas del pedido. Antes
  de registrar la entrega se pide confirmación.
- En la app del mesero, filtros por **Todos / Mesas / Recoger / Domicilio** ayudan a encontrar el siguiente pedido;
  los contadores corresponden a los pedidos cargados y las acciones conservan las reglas de entrega existentes.
- La entrega de retiro **no lleva PIN** (el cliente está presente), pero **solo se entrega pagado**: mientras no se
  cobre en caja la tarjeta muestra "Por cobrar en caja" en lugar del botón (`pagado` de `GET /clientes/operacion/pedidos`;
  el backend responde 422 si se intenta entregar sin pagar).
- **Domicilios:** los repartidores pueden tomarlos desde su pestaña *Disponibles* apenas están `LISTO` (ver *App del
  repartidor*). La tarjeta no tiene botón: indica "En la bolsa de repartidores · esperando que lo tomen" y
  desaparece cuando un repartidor lo toma. Ya no hay paso *Enviar para entrega* en la app (el endpoint
  `POST /clientes/pedidos/{codigo}/despachar` sigue existiendo en el backend). Los domicilios solo se muestran a
  quien tiene el permiso `pedidos:despachar` (`COCINA` y `MESERO` por defecto; una sesión abierta lo recibe al
  renovar su token o volver a iniciar sesión).
- Si una de las dos listas no se puede cargar (por ejemplo, un permiso que falta) se muestra la otra con un
  aviso; si falla una entrega, la tarjeta no cambia.
- Usa `GET /pedidos?estado=LISTO`, `POST /pedidos/{codigo}/entregar`,
  `GET /clientes/operacion/pedidos?estado=LISTO&entrega=RETIRAR` (y `…=DOMICILIO` con `estado=LISTO` o `ENVIADO`),
  y `POST /clientes/pedidos/{codigo}/entregar`.

### Efectivo de los repartidores (mesero, solo lectura)

Con el permiso `pagos:rendiciones-ver` el mesero ve la pestaña **Efectivo**: lo que cada repartidor cobró contra entrega y
aún no rinde al cajero, agrupado por repartidor y pedido, con el total (`GET /cobros/rendiciones/pendientes`; se actualiza
cada 20 s). Es solo lectura: el cajero recibe el dinero desde la web (*Cobros de la app*).

## Pedido a domicilio (cliente)

En el detalle de un pedido (`app/pedido/[codigo]`) y en *Mis pedidos*:

- **Estados:** además de los de preparación, un domicilio pasa por **Enviado para entrega** (cocina o mesero lo
  enviaron y espera repartidor). La barra de progreso del domicilio tiene 7 etapas: pedido recibido,
  preparando, listo, **enviado para entrega**, en camino, llegó (pendiente de confirmación) y entrega
  confirmada. Un pedido enviado sigue contando como **activo**. Los textos de cada estado están en
  `features/pedidos/estados.ts`, con una prueba que exige que todos tengan etiqueta.
- **Tu código de entrega:** mientras el domicilio está en curso (confirmado, en preparación, listo o enviado), el
  detalle muestra una tarjeta con el **PIN de 4 dígitos** que el cliente le dice al repartidor **solo cuando
  recibe su pedido**. Se consulta aparte con `GET /clientes/pedidos/{codigo}/pin-entrega` (no viaja en el
  resumen del pedido ni por el canal en vivo), se vuelve a pedir cuando cambia el estado y se descarta si no
  son exactamente 4 dígitos. Si el repartidor agotó los intentos, la tarjeta avisa que debe comunicarse con
  el restaurante para que lo restablezca. En un retiro no hay PIN.
- Al entregar el repartidor con el PIN correcto, el pedido pasa a **Entregado**; la **confirmación de
  recepción** del cliente sigue disponible desde el detalle (doble confirmación).

### Checkout a domicilio: "¿Dónde te lo llevamos?"

El checkout (`app/checkout.tsx`) guía al cliente por tres pasos: **Pedido**, **Entrega** y **Pago**. Puede volver a
los pasos anteriores desde el indicador superior. El resumen del pedido y el total permanecen visibles en la franja
inferior, y la confirmación conserva la misma clave de idempotencia durante el flujo.

Al elegir *Domicilio*, el cliente marca **dónde vive** como en las apps de reparto:

La opción **A domicilio** aparece junto a **Recoger en local** cuando el backend informa que el servicio está
habilitado; se puede elegir antes de fijar el punto y entonces se muestran la dirección y el mapa. La app mantiene
la modalidad seleccionada mientras verifica cobertura y bloquea el avance si no puede entregar en ese punto.
Si el restaurante no habilitó o no configuró domicilios, la opción queda visible pero deshabilitada con el motivo.

1. **Mis direcciones:** si ya tiene direcciones registradas, las ve como fichas; al tocar una se rellena todo
   (etiqueta, descripción, referencia, teléfono y punto del mapa). Si no la modifica, el pedido **reutiliza esa
   dirección** en lugar de crear una nueva por pedido; si cambia algo, se registra una dirección nueva.
2. **Mapa (`SelectorUbicacion`):** busca una dirección (al elegir un resultado se coloca el **marcador** en ese punto),
   usa *Mi ubicación actual* o marca un punto tocando el mapa. La vista es **2D**, con fondo oscuro, ruta naranja,
   control para centrar y fuentes alternativas de teselas si un proveedor no responde. Si no cargan ni las fuentes
   alternativas, la pantalla explica el problema y permite reintentar el mapa; la búsqueda y el marcador manual siguen
   disponibles.
   La app comprueba el permiso y el servicio GPS, usa una ubicación reciente si está disponible y limita la espera
   por una lectura nueva; si no puede obtenerla, explica qué revisar y deja ajustar el marcador manualmente.
   El punto es obligatorio para el domicilio y solo se fija al pulsar *Confirmar ubicación*.
3. **Ruta estimada:** desde el mapa puede solicitar la ruta vial desde el restaurante. El backend usa OpenRouteService,
   mantiene su clave del lado del servidor y devuelve la geometría, distancia y duración estimadas para dibujarlas en
   naranja sobre el mapa. Si el servicio de rutas no responde, el cliente puede continuar con la ubicación marcada.
4. **Zona de entrega:** si el administrador definió un radio, el mapa dibuja el **círculo** de la zona y, al marcar el
   punto, la app pregunta al backend (`GET /clientes/entrega/cobertura`) y muestra "Entregamos aquí · 2,3 km" o
   "Fuera de la zona de entrega (máximo 5,0 km)"; fuera de la zona no deja confirmar el punto. La app no mide
   distancias: presenta lo que responde el backend (`features/ubicacion/cobertura.ts`, con pruebas). El backend
   vuelve a validar al crear y confirmar el pedido.
5. **Referencia y teléfono:** en la misma pantalla, debajo del mapa ("Casa blanca, portón negro…").
6. **Método de pago:** la app ofrece los que el backend tiene habilitados (hoy **efectivo** y **transferencia**) y
   muestra la **tarjeta como "Próximamente"**, sin poder elegirla, hasta que exista la pasarela de pagos
   (`features/pedidos/pago.ts`, con pruebas).
7. **Costo de envío:** el recargo lo informa el backend (`GET /clientes/entrega/condiciones`); la app ya no lo trae
   escrito. La etiqueta de la dirección viene como "Casa" y se puede cambiar.

## App del repartidor

Entra aquí quien tiene el rol `DELIVERY`, para mostrar también el estado cuando aún no está habilitado. Las
operaciones requieren los permisos `delivery:mis-entregas` y `delivery:recorrido-operar`, y el backend valida
además el estado operativo. Todo el código está en `src/features/delivery` y las rutas en `src/app/(delivery)`.
Tiene dos pestañas, **Mis entregas** y **Disponibles**, dentro de un panel. El detalle, el recorrido y la multientrega se abren como pantallas del Stack, sin la barra inferior y con regreso a la pantalla anterior. La interfaz usa fondo gris oscuro, tarjetas crema, acciones naranjas y una cabecera con logo y perfil; el detalle presenta el mapa y los datos del pedido.

| Pantalla | Qué hace |
|---|---|
| **Mis entregas** (`index`) | Asignaciones activas y recorridos abiertos (`GET /delivery/mis-entregas`), con *pull to refresh*. Mientras un pedido siga `ASIGNADA` y fuera de un recorrido, *Soltar pedido* lo libera (pide confirmación) y vuelve a estar disponible. |
| **Mis entregas**, efectivo | Si el repartidor cobró efectivo contra entrega y aún no lo rinde, un aviso arriba indica cuánto **debe al cajero** (`GET /delivery/mi-efectivo`). Una entrega a domicilio en efectivo muestra "Cobra $X en efectivo" en su tarjeta y en el modal del código de entrega; el backend registra el cobro al confirmar el PIN. |
| **Disponibles** (`disponibles`) | Bolsa de repartidores: domicilios listos (o ya enviados) que aún no tienen repartidor; entran apenas cocina los marca listos, y una transferencia sin verificar en caja no aparece hasta que se cobre (`GET /delivery/pedidos-disponibles`, se actualiza cada 15 s). Antes de tomar solo se ve el **primer nombre** y la dirección. *Tomar pedido* lo asigna al repartidor; si otro se adelantó (409) o ya tiene el tope de pedidos sin entregar (422), se avisa el motivo. |
| **Detalle de la entrega** (`entrega/[id]`) | Dirección, referencia, cliente y teléfono; mapa con la ruta, distancia y tiempo estimados. Etapa de **recogida** (su ubicación → restaurante) y de **entrega**. Botones *Iniciar reparto*, *Marcar como entregado* (pide el PIN del cliente) y *Finalizar recorrido*. |
| **Múltiples entregas** (`multientrega`) | Elige varios pedidos asignados, **optimiza** el orden (por duración o distancia) con ORS y crea el recorrido. |
| **Recorrido activo** (`recorrido/[id]`) | Paradas en orden con el mapa; marca cada una entregada (con el PIN del cliente) o con **incidencia** (motivo obligatorio), recalcula la ruta desde su ubicación y finaliza cuando no queda ninguna pendiente. |

Detalles de comportamiento:

- **Entregar pide el PIN**: al marcar una entrega se abre un panel donde se escriben los 4 dígitos que el cliente
  le dice al recibir su pedido (`PinEntregaModal`; solo se envía con exactamente 4 dígitos). El backend lo
  verifica: si es incorrecto muestra "Te quedan N intentos" y al quinto fallo queda **bloqueado** (el panel
  sugiere registrar una incidencia; el administrador puede restablecerlo). Cada entrega lleva un
  `Idempotency-Key`, y si la respuesta se perdió pero la petición llegó, reintentar devuelve éxito sin pedir el PIN.
- **Sin conexión no se puede entregar**: el PIN se verifica en el servidor, así que la app avisa y se reintenta
  con señal. La cola offline de entregas que existía antes **se retiró**.
- Si el servicio de rutas no está disponible (**503**), la pantalla lo indica y no se rompe.
- La ubicación del repartidor se usa solo en el teléfono para dibujar su posición y recalcular rutas; **no se
  envía al servidor de forma continua**.
- Para el mapa se usa `MapaRuta` con la geometría que devuelve el backend; la app nunca llama a ORS ni
  conoce su clave.
- **Perfil y cerrar sesión:** el ícono de perfil de la cabecera abre el mismo panel que usan el mesero y la
  cocina (`PerfilSheet`), con los datos de la cuenta y *Cerrar sesión*.
- Un repartidor que aún no está `HABILITADO` (pendiente o suspendido) recibe **422** del backend y quien no
  figura como repartidor recibe **403**: en ambos casos la pantalla muestra el aviso "Aún no estás habilitado"
  (regla en `features/delivery/acceso.ts`, con prueba).
- Las cuentas de repartidor las crea el administrador desde la web (no hay registro en la app) y nacen habilitadas. Si
  el administrador lo suspende, la app muestra «Tu cuenta está suspendida» (backend: 422 con «suspendida»; ver
  `avisoNoHabilitado` en `features/delivery/acceso.ts`, con prueba); si nunca fue habilitado, «Aún no estás habilitado».

## Probar en el navegador

`npx expo start --web` sirve para revisar pantallas rápido, pero no reproduce todo el comportamiento del teléfono:

- Los avisos y confirmaciones usan `mostrarDialogo` (`src/components/ui/dialogo.ts`), que abre la ventana con el estilo de las alertas de la app (`DialogoConfirmacion.tsx`, montada en el layout raíz): tarjeta crema, icono de color arriba y botones. Una acción `destructive` la pinta en rojo; el cuarto parámetro elige la variante (`error`, `aviso`, `exito`) o el icono. Funciona igual en el teléfono y en la web; solo si el proveedor no está montado recurre a `Alert.alert` (o a `window.confirm` en el navegador, donde `Alert.alert` no hace nada). No uses `Alert.alert` directamente.
- Los grupos de rutas (`(tabs)`, `(waiter)`, `(kitchen)`, `(delivery)`) comparten la ruta `/`, así que la web puede montar un instante la pantalla de otro grupo antes de redirigir. Cada grupo con llamadas a la API (por ejemplo `(delivery)`) valida el permiso antes de montar sus pantallas.
- Las cargas de imágenes de producto se hacen desde la web de administración y requieren que el servidor de archivos configurado en `backend/.env` (`APP_MEDIA_*`) sea alcanzable desde la red del backend.

## Endpoints que consume

Las respuestas SPI y DTO web de pedidos pueden convertirse al modelo de
presentación común mediante `features/pedidos/normalizarPedido.ts`. El adaptador
normaliza nombres, mayúsculas, moneda y fechas, y rechaza datos inconsistentes.
Su tabla de mapeo y casos de prueba están documentados en
[`docs/api/patrones-traduccion-pedidos.md`](../docs/api/patrones-traduccion-pedidos.md).

| Pantalla | Endpoint | Auth |
| --- | --- | --- |
| Menú / detalle | `GET /api/v1/menu` | público |
| Login / refresh / logout / me | `/api/v1/auth/*` | login: no; resto: sí |
| Historial / carrito / dirección | `/api/v1/clientes/*` | sí |
| PIN de entrega de un domicilio | `GET /clientes/pedidos/{codigo}/pin-entrega` | sí |
| Checkout a domicilio: zona, recargo y ruta estimada | `GET /clientes/entrega/condiciones`, `GET /clientes/entrega/cobertura?lat=&lng=`, `POST /clientes/entrega/ruta`, `GET /clientes/direcciones` | sí |
| Checkout | `POST /clientes/pedidos` → `POST /clientes/pedidos/{codigo}/confirmar` | sí |
| Mesero: mesas y zonas | `GET /mesas` | sí |
| Mesero: enviar pedido | `POST /pedidos` → `POST /pedidos/{codigo}/items` → `POST /pedidos/{codigo}/confirmar` (si falla, `DELETE /pedidos/{codigo}`) | sí |
| Cocina / pestaña Cocina | `GET /comandas?activas=true`, `GET /areas`, `POST /comandas/{id}/en-preparacion`, `POST /comandas/{id}/listo` | sí |
| Mostrador / pestaña Listos | `GET /pedidos?estado=LISTO`, `POST /pedidos/{codigo}/entregar`, `GET /clientes/operacion/pedidos`, `POST /clientes/pedidos/{codigo}/entregar` | sí |

Notas de contrato:
- Dinero: el backend serializa `BigDecimal` como **número** JSON.
- Errores: ProblemDetail (RFC 7807) con `fieldErrors` como mapa
  campo→mensaje; la app los mapea a `ApiError`.
- Idempotencia (RF-24/25): crear y confirmar usan la misma
  `idempotencyKey`; reintentos no duplican pedidos.
- Estado en vivo del pedido: el backend empuja los cambios por WebSocket
  (`/topic/pedido/{codigo}`, RF-43) y la app los recibe en el detalle del pedido y en *Mis pedidos*
  (domicilios activos); el seguimiento se consulta además por REST como respaldo.

## Comandos

```bash
npm install           # instala las dependencias fijadas en package-lock.json
npx expo start --clear # limpia la caché y abre el servidor de desarrollo
npx tsc --noEmit      # typecheck
```

Expo Go debe ser compatible con el SDK del proyecto. Si aparece el mensaje
"Project is incompatible with this version of Expo Go", actualiza Expo Go
desde la tienda y vuelve a iniciar el servidor con `npx expo start --clear`.
Este proyecto usa SDK 58. Para alinear dependencias al SDK declarado, ejecuta
`npx expo install --fix` y luego `npx expo-doctor`.

Para generar un build nativo Android, reemplaza el valor de ejemplo de
`android.config.googleMaps.apiKey` en `app.json` por una clave restringida por
nombre de paquete y SHA-1, suministrada fuera del repositorio. El campo de API
key no se necesita para abrir el proyecto en Expo Go.

## Pendientes

- Domicilio: autocompletar la descripción de la dirección a partir del punto marcado en el mapa (hoy solo se
  rellena al elegir un resultado de la búsqueda) y gestionar las direcciones guardadas desde el checkout.
- Cobro de los pedidos de la app (efectivo contra entrega en el domicilio, caja en el retiro). El pago con
  tarjeta queda pendiente de la pasarela de pagos.

La ficha de producto del cliente se abre en una pantalla independiente con imagen, descripción, extras disponibles y cantidad. El botón + de la tarjeta agrega directamente al carrito.

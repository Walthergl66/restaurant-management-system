# API — restaurant-management-system

Base URL: `http://localhost:8080/api/v1` (prod) o `http://localhost:8080` (dev, `SERVER_PORT`).

## Autenticación

- El nombre de acceso del administrador inicial es `ADMIN_INITIAL_EMAIL` (correo). En desarrollo, si no se define, conserva el valor `admin`.
- En producción se requieren `ADMIN_INITIAL_EMAIL` y `ADMIN_INITIAL_PASSWORD`. Solo crean la cuenta si todavía no existe ningún usuario con rol `ADMIN`; no modifican una cuenta ya creada.
- `POST /api/v1/auth/login` → `{accessToken, refreshToken, usuario}` (JWT HS256 de 32+ caracteres; el token de acceso dura 1 h y el de renovación 7 días, configurables con `JWT_EXPIRATION_MS` y `JWT_REFRESH_EXPIRATION_MS`)
- `POST /api/v1/auth/refresh` → renueva `accessToken` con `refreshToken`
- `POST /api/v1/auth/logout` → revoca `refreshToken`
- `GET /api/v1/auth/me` → usuario actual
- `POST /api/v1/auth/registro` → alta de cliente (correo, nombre, cédula, celular, contraseña) → 201, pendiente de verificar el correo; envía el primer código de verificación
- `POST /api/v1/auth/verificar-email` → `{username, codigo}` → tokens si el código es válido
- `POST /api/v1/auth/reenviar-verificacion` → `{username}`; respuesta 204 uniforme; reenvía solo si la cuenta activa aún no verificó su correo y el límite lo permite
- `POST /api/v1/auth/solicitar-recuperacion` → `{email}` (correo válido obligatorio); responde 200 con `{"usuarioEncontrado": boolean}`. Devuelve `false` solo si no hay cuenta para ese correo y `true` si la cuenta existe, incluso si está inactiva, no es elegible o tiene bloqueado el envío. Esta respuesta permite saber si el correo está registrado. Solo envía un código de 6 dígitos (vigencia 30 min) a cuentas activas `CLIENTE` y `DELIVERY` que puedan recuperarse por correo.
- `POST /api/v1/auth/verificar-recuperacion` → `{username, token}`; responde 204 si el código de 6 dígitos está vigente y pertenece a esa cuenta. No lo consume.
- `POST /api/v1/auth/restablecer-password` → `{token, nuevaPassword}`; `token` debe contener exactamente 6 dígitos numéricos, vuelve a validarse y se consume al cambiar la contraseña
- La recuperación por correo está habilitada para cuentas activas `CLIENTE` y `DELIVERY`. Otros roles deben contactar al administrador; la respuesta de solicitud informa únicamente si la cuenta existe y los códigos de cuentas que dejaron de ser elegibles se rechazan.
- `PATCH /api/v1/usuarios/{id}/password` → `{nuevaPassword}` (`usuarios:editar`): el administrador fija la contraseña de una cuenta del personal. **Rechaza (422) las cuentas de rol `CLIENTE`**: de un cliente solo se puede bloquear (`PATCH /usuarios/{id}/estado`) o eliminar la cuenta; el cliente recupera su contraseña por correo. El repartidor también puede recuperarla por correo.
- **Sesiones tras cambios del administrador** (`PUT /api/v1/usuarios/{id}`, `PATCH /usuarios/{id}/estado`, `PATCH /usuarios/{id}/password`): cambiar el **rol** o los **permisos efectivos** invalida al instante los access tokens emitidos (versión de sesión), pero **no** revoca los refresh tokens: `POST /auth/refresh` emite un acceso con el rol y los permisos nuevos, y la app lleva al usuario a su pantalla sin volver a iniciar sesión. **Desactivar** la cuenta o **fijar su contraseña** revoca además los refresh tokens (`/auth/refresh` responde 401; si está desactivada, con el detalle `El usuario está desactivado`). Editar otros datos (nombre, celular) o reenviar el mismo estado no toca las sesiones.
- `PATCH /api/v1/usuarios/me/password` → `{passwordActual, nuevaPassword}` (autenticado, cualquier rol): cambia la contraseña propia; 422 si la actual no coincide o la nueva es igual a la actual, 400 si la nueva no cumple la política. Responde 204 y **revoca todas las sesiones** (también la actual: hay que iniciar sesión de nuevo). Registra `PASSWORD_CAMBIADA` en auditoría.

Header: `Authorization: Bearer <accessToken>`.

Errores de `POST /api/v1/auth/login`: `401 no-autenticado` ("Usuario o contraseña incorrectos") tanto si el usuario no existe como si la contraseña no coincide, para no revelar qué cuentas existen; `403 cuenta-inactiva` si la contraseña es correcta pero la cuenta está desactivada; `403 correo-no-verificado` si falta verificar el correo; `400 validacion` si faltan campos.

Rate limit: `POST /login`, `/refresh`, `/reenviar-verificacion`, `/solicitar-recuperacion`, `/verificar-recuperacion`, `/restablecer-password` y `PATCH /usuarios/me/password` → 5/min por IP (429 `urn:problem:restaurante:rate-limit`), deshabilitado en `test`.

Los envíos de códigos de verificación y recuperación tienen además un límite persistido e independiente por cuenta y tipo: el primer envío cuenta, debe pasar un minuto entre envíos y el tercer envío inicia una suspensión de 15 minutos. Tras 15 minutos sin enviar, el contador se reinicia. La suspensión bloquea envíos, no la verificación ni el uso de códigos vigentes; `usuarioEncontrado` sigue indicando si la cuenta existe. El registro inicial también cuenta y los límites de la app son indicativos; la API es la autoridad.

## Módulos

| Módulo | Prefijo | Permisos |
|---|---|---|
| usuarios | `/api/v1/usuarios`, `/api/v1/auth` | `usuarios:ver/crear/editar/eliminar`, `roles:asignar` |
| catalogo | `/api/v1/categorias`, `/api/v1/areas`, `/api/v1/extras`, `/api/v1/productos` | `catalogo:ver/gestionar` |
| mesas | `/api/v1/mesas`, `/api/v1/mesas/zonas` | `mesas:ver/gestionar` |
| pedidos | `/api/v1/pedidos` | `pedidos:ver/crear/editar/confirmar`, `pedidos:entregar` (`pedidos:estado-preparacion` y `pedidos:estado-listo` se usan en comandas; `pedidos:retiro-mostrador` en el retiro de la app) |
| comandas | `/api/v1/comandas`, `/api/v1/comandas/impresion/pendientes` | `comandas:ver/reenviar`, `pedidos:estado-preparacion`, `pedidos:estado-listo` |
| clientes | `/api/v1/clientes` (carrito, pedidos, historial, direcciones; `/operacion/pedidos`, `/pedidos/{codigo}/entregar` y `/despachar` para el mostrador; `/pedidos/{codigo}/pin-entrega`) | `pedidos:retiro-mostrador` (mostrador), `pedidos:despachar`, `clientes:menu-ver`, `clientes:carrito-gestionar`, `clientes:pedido-crear/confirmar`, `clientes:historial-ver`, `clientes:cuenta-nueva` |
| delivery | `/api/v1/delivery` (repartidores, asignaciones, recorridos, rutas, confirmaciones, ubicación del restaurante) y `/api/v1/clientes/pedidos/{codigo}/confirmar-recepcion` y `/seguimiento` | `delivery:mis-entregas`, `delivery:recorrido-operar`, `delivery:repartidores-gestionar`, `delivery:asignaciones-gestionar`, `delivery:confirmacion-resolver`, `delivery:config-gestionar` |
| cobros | `/api/v1/cobros/pedidos-app` (por cobrar y cobrar en caja los pedidos de la app) | `pagos:cobrar` |
| cuentas | `/api/v1/cuentas` | `cuentas:ver/gestionar` |
| pagos/facturación/caja | `/api/v1/cuentas/{id}/cobros`, `/api/v1/cajas` | `pagos:cobrar`, `facturacion:emitir`, `caja:apertura/movimientos/cierre` |
| finanzas/reportes/auditoria | `/api/v1/finanzas`, `/api/v1/reportes`, `/api/v1/auditoria` | `finanzas:ver`, `reportes:ver`, `auditoria:ver` |
| ventas | `/api/v1/ventas/dias`, `/api/v1/ventas/dias/{fecha}` | `reportes:ver` |
| menú público | `GET /api/v1/menu` (sin auth, QR) | — |
| salud | `GET /api/health` (vida), `GET /api/ready` (PostgreSQL: 200/503), `GET /actuator/health` | — |
| docs | `GET /v3/api-docs`, `GET /swagger-ui.html` | — |

### Mesas y zonas

Las mesas se ubican en **zonas** del restaurante (Salón, Terraza, Patio…) que define el
administrador. "Zona" no es lo mismo que "área": las áreas del catálogo (`/api/v1/areas`)
son áreas de **preparación** (Cocina, Barra) y dividen las comandas.

| Operación | Endpoint | Permiso |
|---|---|---|
| Listar zonas en su orden, con el número de mesas de cada una | `GET /api/v1/mesas/zonas` | `mesas:ver` |
| Crear una zona (queda al final del orden) | `POST /api/v1/mesas/zonas` `{nombre}` → 201 | `mesas:gestionar` |
| Renombrar | `PUT /api/v1/mesas/zonas/{id}` `{nombre}` | `mesas:gestionar` |
| Guardar el orden de todas las zonas | `PUT /api/v1/mesas/zonas/orden` `{ids:[…]}` | `mesas:gestionar` |
| Eliminar | `DELETE /api/v1/mesas/zonas/{id}` → 204 | `mesas:gestionar` |

Reglas:

- El nombre es obligatorio, de hasta 60 caracteres, y único sin distinguir mayúsculas, espacios ni
  tildes ("Terraza", "terraza " y "TERRAZA" son la misma): un duplicado responde **409**. La primera
  letra se guarda en mayúscula.
- `PUT …/orden` debe recibir **todas** las zonas, cada una una sola vez; si la lista está incompleta
  o repetida responde **422** y no cambia nada.
- Una zona **solo se elimina si no tiene mesas**, y siempre debe quedar al menos una: en otro caso,
  **422**.

Mesas (`/api/v1/mesas`):

- El código visual `M01` se deriva de `numero: 1`; `id` identifica el registro y no es el
  número visible. El código no se envía ni se guarda como campo adicional. El formulario web
  acepta nuevos números de 1 a 99; la API sigue aceptando cualquier entero positivo. Definir
  si el límite debe aplicarse también a la API queda pendiente de decisión de producto.
- `numero` es único entre todas las zonas, incluso para mesas deshabilitadas. Crear o cambiar
  a un número existente responde **409**. `DELETE /api/v1/mesas/{id}` deshabilita la mesa:
  conserva `id` y `numero`, que se pueden volver a usar habilitando el mismo registro.
- La web conserva la edición de mesas anteriores con `numero > 99` si no se renumeran.
- `MesaRequest` incluye `zonaId` (opcional). Al crear sin `zonaId` la mesa va a la **primera zona**;
  al actualizar sin `zonaId` conserva la que tiene.
- `MesaResponse` incluye `zonaId`, `zonaOrden` y `ubicacion`, que ahora es el **nombre de la zona**
  (se conserva por compatibilidad). El campo de texto libre `ubicacion` ya no se puede enviar.
- `MesaResponse.estado` lo mantiene el backend según la cuenta: pasa a **`OCUPADA`** cuando se abre la
  cuenta de la mesa (primer pedido) y vuelve a **`LIBRE`** cuando la cuenta se cierra, sea por cobro,
  por cierre manual o al cancelar el último borrador. Deshabilitar o habilitar la mesa no cambia su
  estado. `RESERVADA` e `INACTIVA` existen en el enum pero ningún flujo las usa todavía (pendiente de
  decisión). La migración `V23__mesas_ocupadas_backfill.sql` marca como ocupadas las mesas que ya
  tenían una cuenta abierta.
- La migración `V21__zonas_de_mesas.sql` convirtió las ubicaciones existentes en zonas y eliminó la
  columna `ubicacion`; conviene pedir un respaldo de la base antes de aplicarla.

### Pedidos de salón: filtro y entrega

- `GET /api/v1/pedidos?mesaId=&estado=` (`pedidos:ver`): con `estado` devuelve solo los pedidos de ese
  estado (p. ej. `LISTO`); sin `estado` devuelve todos menos los anulados.
- El dashboard y el monitor web consultan también `GET /api/v1/pedidos?estado=ANULADO` para incluir
  los anulados de salón en el [listado combinado](#monitor-administrativo-de-pedidos-de-la-app).
- `POST /api/v1/pedidos/{codigo}/entregar` (`pedidos:entregar`): el mesero marca **servido** un pedido que
  cocina dejó `LISTO`. Pasa a `ENTREGADO`; repetir la llamada responde 200 sin cambios; si el pedido no
  está `LISTO` responde **422**.
- `GET /api/v1/cobros/pedidos-app/por-cobrar` incluye `creadoAt` y `noCobradoAt` de cada pedido; la web deshabilita «Cobrar» (en pedidos de la app y en cuentas de mesa) cuando el pedido es de un día anterior o ya está marcado como no cobrado.
- **No cobrado:** un pedido (de mesa o de la app) que pasa un día sin cobrarse se marca solo como no cobrado (`noCobradoAt` en la respuesta, con corte a medianoche de la zona del negocio; revisión diaria a las 00:05 y al arrancar). Ya no puede cobrarse (422), su cuenta de mesa se cierra sin cobro, no suma a ventas y queda en auditoría (`VENTA_NO_COBRADA`: monto, fecha del pedido y cajero que tenía la caja ese día, o «sin caja abierta ese día»).
- La respuesta de pedido incluye `completadoAt` (instante en que el pedido quedó entregado **y** cobrado; `null`
  mientras falte alguna de las dos cosas). Al cobrar la cuenta de una mesa, todos sus pedidos (`CONFIRMADO`, `EN_PREPARACION` o `LISTO`) pasan a `ENTREGADO` y se
  completan en ese instante. En los pedidos de la app, el cobro (en caja o contra entrega) cuenta como venta en el instante del cobro, esté o no entregado el pedido; entregarlo después no mueve la venta.

### Comandas para la cocina

- `GET /api/v1/comandas?areaId=&estado=&activas=` (`comandas:ver`). Con `activas=true` devuelve lo que la
  cocina necesita ver: todas las `PENDIENTE` y `EN_PREPARACION`, más las `LISTO` modificadas en las últimas
  **2 horas** (ventana fijada en el código; *pendiente de validar con el negocio*). Con `activas=true` el
  parámetro `estado` no se usa. Sin él, el listado no tiene límite.
- Cada comanda incluye, además de sus líneas: `mesaNumero` (solo en pedidos de salón), `canal`
  (`SALON` o `APP`) y `entrega` (`RETIRAR` o `DOMICILIO`, solo en pedidos de la app). Los campos nulos se
  omiten del JSON.
- **Autenticación del agente de impresión:** además del JWT de un usuario con `comandas:ver`, el agente puede enviar el encabezado `X-Agente-Clave` con el valor de `AGENTE_IMPRESION_CLAVE` (32+ caracteres, sin usuario ni sesión). La clave autentica a `agente-impresion` con la única autoridad `comandas:ver` y **solo** en `GET /comandas/impresion/pendientes` y `POST /comandas/impresion/{id}/enviado|error`; en cualquier otra ruta, o con una clave incorrecta o ausente, responde 401. Sin `AGENTE_IMPRESION_CLAVE` (o con menos de 32 caracteres) el encabezado se ignora.
- `GET /api/v1/comandas/impresion/pendientes` (`comandas:ver`): órdenes de impresión para el agente local. Además de
  `{id, pedidoCodigo, numeroComanda, areaId, areaNombre, evento, intentos, creadaAt}`, cada orden trae el contenido del
  ticket: `tipo` (`ORDEN` o `CANCELACION`), `canal` (`SALON` o `APP`), `mesaNumero` (solo salón), `entrega` (`RETIRAR` o
  `DOMICILIO`, solo app), `reimpresion` (`true` si la orden nació de `POST /comandas/{id}/reimprimir`, cuyo `evento` es
  `comanda.reimpresion`; las originales conservan `comanda.impresion`) y `lineas` (`productoId`, `nombreProducto`,
  `cantidad`, `extras`, `ingredientes`, `observaciones`, `orden`). Si la comanda ya no existe, los campos del ticket se
  omiten (salvo `reimpresion`).
- `POST /api/v1/comandas/impresion/{id}/enviado` confirma la impresión (la orden pasa a `ENVIADO`).
  `POST /api/v1/comandas/impresion/{id}/error` (`{"motivo": "..."}`) cuenta un intento fallido: la orden sigue
  `PENDIENTE` (y el agente la vuelve a recibir en `pendientes`, con `intentos` incrementado) hasta que `intentos`
  alcanza `app.impresion.reintentos-max` (3 por defecto); entonces pasa a `FALLIDO` y deja de entregarse.
  `POST /comandas/{id}/reimprimir` crea una orden nueva `PENDIENTE`. Cada reimpresión queda auditada en `auditoria.reimpresiones_comanda`; `rol_solicitante` guarda solo el rol de quien la pidió (sin permisos, máximo 100 caracteres).
- Cada comanda (listados, `GET /comandas/{id}` y respuestas de las transiciones) incluye `impresion`: el estado de su
  orden de impresión más reciente (`PENDIENTE`, `ENVIADO` o `FALLIDO`); se omite si la comanda no tiene orden. Permite
  mostrar las comandas que no se imprimieron (`FALLIDO`) y reimprimirlas. En los listados se calcula con una sola
  consulta para todas las comandas.
- `POST /api/v1/comandas/{id}/en-preparacion` (`pedidos:estado-preparacion`) y
  `POST /api/v1/comandas/{id}/listo` (`pedidos:estado-listo`). Una comanda de **orden** debe pasar por
  preparación antes de `LISTO`; una de **cancelación** (generada al aprobar una anulación) se da por
  enterada pasando directamente de `PENDIENTE` a `LISTO`. El pedido avanza cuando todas sus áreas llegan
  al estado. Ambas llamadas son idempotentes.

### Cobro de los pedidos de la app en caja

El **retiro se paga en caja** antes de entregarlo en el mostrador, y la **transferencia** de un domicilio la **verifica
el cajero** antes de enviarlo. El **efectivo de un domicilio** no se cobra aquí: lo cobra el repartidor contra entrega
(ver más abajo). Cada cobro queda como **ingreso en la caja abierta** y se audita. Un pedido se cobra **una sola vez**.

| Operación | Endpoint | Permiso |
|---|---|---|
| Pedidos de la app por cobrar (retiros y domicilios con transferencia sin verificar) | `GET /api/v1/cobros/pedidos-app/por-cobrar` → `[{pedidoClienteId, codigo, estado, metodoEntrega, metodoPago, total, clienteNombre}]` | `pagos:cobrar` |
| Cobrar un pedido | `POST /api/v1/cobros/pedidos-app/{codigo}/cobrar` `{metodo, referencia}` → `{cobroId, codigo, metodo, monto, estado, referencia}` | `pagos:cobrar` |

Reglas:

- El **importe sale del pedido** (subtotal más costo de entrega), nunca de la petición.
- `metodo` debe estar habilitado (hoy `EFECTIVO` o `TRANSFERENCIA`; la tarjeta responde **422**). Una `TRANSFERENCIA`
  exige `referencia` (hasta 80 caracteres); en efectivo se ignora.
- **422** si el pedido está sin confirmar o anulado, si es un **domicilio en efectivo** ("lo cobra el repartidor
  contra entrega") o si **no hay caja abierta** ("abra caja antes de cobrar").
- Es **idempotente**: cobrar un pedido ya pagado devuelve ese mismo cobro sin repetir el ingreso en la caja.
- **Entrega en el mostrador:** `POST /clientes/pedidos/{codigo}/entregar` de un retiro responde **422** ("El pedido
  aún no está pagado: cóbralo en caja antes de entregarlo") mientras no esté `PAGADO`.
- **Envío para entrega:** `POST /clientes/pedidos/{codigo}/despachar` de un domicilio pagado por **transferencia**
  responde **422** ("La transferencia aún no está verificada en caja…") hasta que el cajero la cobre. Un domicilio
  en efectivo se envía sin cobro previo.

### Pedidos de la app en el mostrador (retiro)

Mesero o cocina entregan al cliente su pedido de retiro, **sin PIN** (el cliente está presente):

- `POST /api/v1/clientes/pedidos/{codigo}/entregar` (`pedidos:retiro-mostrador`): un pedido de `RETIRAR` que
  está `LISTO` pasa a `ENTREGADO` y se avisa al cliente por su canal en vivo. Idempotente. Un pedido a
  **domicilio** responde **422** ("El domicilio lo entrega el repartidor"), igual que uno que aún no
  está listo.
- `GET /api/v1/clientes/operacion/pedidos?estado=LISTO&entrega=RETIRAR` (`pedidos:retiro-mostrador`; ambos
  parámetros son obligatorios): lista, del más antiguo al más reciente, `{codigo, estado, entrega,
  clienteNombre, pagado, lineas:[{nombreProducto, cantidad}]}`. `pagado` indica si el pedido ya está cobrado (en caja,
  o efectivo contra entrega ya rendido) y es lo que habilita la entrega de un retiro; no incluye más datos de pago ni de
  entrega. Un estado o una forma de entrega no válidos responden **422**.
- Los pedidos **a domicilio** los entrega el repartidor (ver [Delivery](#delivery-reparto-a-domicilio)); su efectivo se
  cobra contra entrega y se rinde al cajero (ver más arriba).

### Monitor administrativo de pedidos de la app

- `GET /api/v1/clientes/operacion/monitor-pedidos` lista pedidos de clientes para el monitor web y
  `GET /api/v1/clientes/operacion/monitor-pedidos/{codigo}` obtiene su detalle. Ambos requieren rol
  `ADMIN` o `CAJERO` y el permiso `pedidos:ver`; son consultas de solo lectura.
- La lista se ordena por fecha de creación descendente e incluye todos los estados excepto `BORRADOR`,
  incluidos `ENVIADO`, `ENTREGADO` y `ANULADO`. El detalle devuelve **404** para un pedido inexistente
  o borrador.
- Las respuestas usan `PedidoClienteSPI`: código, estado, método de pago y entrega, importes, líneas
  con producto y extras, fechas de creación/actualización, versión y `completadoAt` (instante en que el pedido
  quedó entregado **y** cobrado, lo que ocurra al final; `null` mientras falte alguna de las dos cosas y no cambia
  después; la rendición del efectivo de un domicilio no lo mueve). No incluyen `clienteId`, `direccionId` ni PIN
  de entrega.
- El monitor web combina este origen con los pedidos de salón. En `/pedidos` muestra ambos canales y
  sus filtros; el dashboard usa el mismo listado combinado y muestra sus ocho primeros resultados.

### Métodos de pago habilitados

Hoy se cobra en **efectivo** o **transferencia**. La **tarjeta** queda pendiente de la pasarela de pagos (Datafast
u otra): al tenerla se habilita añadiéndola a `app.pagos.metodos-habilitados` (variable `PAGOS_METODOS_HABILITADOS`,
por defecto `EFECTIVO,TRANSFERENCIA`), sin tocar código. Un nombre desconocido o una lista vacía detienen el
arranque.

| Operación | Endpoint | Permiso |
|---|---|---|
| Métodos habilitados (para la pantalla de caja) | `GET /api/v1/pagos/metodos` → `{habilitados: ["EFECTIVO","TRANSFERENCIA"]}` | `pagos:cobrar` |

- **Cuenta** (`GET /cuentas`, `GET /cuentas/{id}`): incluye `atendidoPor`, el usuario que abrió la cuenta (el mesero que
  atendió la mesa); la web lo muestra como "Atendió".
- **Cobro de una cuenta en caja** (`POST /cuentas/{id}/cobros`): un método no habilitado responde **422** ("El
  método de pago TARJETA aún no está disponible…"), antes de consultar la cuenta. El cobro marca como cobrados los
  pedidos de la cuenta: si cocina o el mesero cambian uno de ellos al mismo tiempo, responde **409** y basta con
  reintentarlo.
- **Pedidos de la app** (`POST /clientes/pedidos`): `metodoPago` debe ser uno de los habilitados; si no, **422**. La
  lista también llega a la app en `GET /clientes/entrega/condiciones` (`metodosPagoHabilitados`), que muestra la
  tarjeta como "Próximamente".
- Los pagos y pedidos **anteriores** con tarjeta siguen siendo válidos en el historial y los reportes.
- **Domicilio:** solo se paga en **efectivo o transferencia** aunque la tarjeta se habilite algún día (el repartidor solo
  cobra efectivo y la transferencia la verifica el cajero): otro método responde **422**. El retiro sí podrá pagarse con tarjeta.
- **Reportes y finanzas** (`GET /reportes/ventas`, `GET /finanzas/resumen`): además de los pagos de las cuentas de
  mesa suman lo **cobrado de los pedidos de la app** que ya está pagado (cobrado en caja, o efectivo de un domicilio ya
  recibido por el cajero, por el monto realmente recibido y en la fecha en que se pagó). El efectivo aún por rendir no
  cuenta, ni tampoco un efectivo recibido en 0 (dinero perdido). En el reporte de ventas cada pedido de la app cobrado cuenta como una venta, y entra en el total, el desglose
  por método y el desglose por día. El desglose **por producto** todavía no incluye los pedidos de la app (pendiente).
  El desglose **por día** corta el día en la zona horaria del negocio (`app.zona-horaria`, variable `APP_ZONA_HORARIA`,
  por defecto `America/Guayaquil`), no en UTC.
- **Ventas por día** (`GET /ventas/dias?desde=YYYY-MM-DD&hasta=YYYY-MM-DD`, `GET /ventas/dias/{fecha}`, permiso
  `reportes:ver`): un pedido cuenta como venta cuando queda **completado** (entregado y cobrado), en el día local del
  negocio (`app.zona-horaria`) de su `completadoAt`. El monto de mesa es la suma de las líneas menos las anulaciones
  aprobadas; el de la app, el total del pedido. La lista devuelve `fecha`, `total`, `totalMesa`, `totalApp` y
  `numeroPedidos` por día, del más reciente al más antiguo, sin los días sin ventas. El detalle agrega `pedidos`
  (`origen` MESA o APP, `codigo`, `monto`, `completadoAt`) y responde **404** si el día no tuvo ventas. Cada pedido se
  cuenta una sola vez y su venta no cambia después. Es independiente del reporte `GET /reportes/ventas`, que cuenta lo
  cobrado por fecha de pago.

### Domicilio en efectivo: cobro contra entrega y rendición al cajero

Un domicilio pagado en **efectivo** lo cobra el **repartidor en la puerta** y debe **rendirlo al cajero**. Al entregar con
el PIN correcto, el sistema registra lo cobrado como **efectivo por rendir** (`POR_RENDIR`) a nombre del repartidor, en la
misma transacción. El cajero lo marca **pagado** solo cuando **recibe el dinero**, y entonces entra como ingreso en la caja
abierta. Mientras esté por rendir, **el cajero no puede darlo por pagado de otra manera** (cobrarlo en caja responde 422).

| Operación | Endpoint | Permiso |
|---|---|---|
| Efectivo por rendir de todos los repartidores, agrupado y con total | `GET /api/v1/cobros/rendiciones/pendientes` → `[{cobradoPor, total, cobros:[{cobroId, pedidoClienteId, codigo, monto, cobradoAt}]}]` | `pagos:rendiciones-ver` (cajero, administrador y **mesero**, este último solo lectura) |
| El cajero recibe el efectivo de un cobro | `POST /api/v1/cobros/rendiciones/{cobroId}/recibir` `{montoRecibido, motivo}` | `pagos:rendiciones` (cajero y administrador) |
| Lo que el repartidor debe entregar (el suyo) | `GET /api/v1/delivery/mi-efectivo` → `{cobradoPor, total, cobros[]}` | `delivery:mis-entregas` |

Reglas:

- `recibir` exige una **caja abierta** (422 "abra caja antes de recibir efectivo"). `montoRecibido` es opcional y por defecto
  es lo cobrado; si **difiere**, `motivo` es obligatorio (422) y queda auditado a nombre del repartidor. Recibir un cobro ya
  recibido responde **422**.
- Cada recepción deja un ingreso `EFECTIVO` en la caja y un registro de auditoría (`RENDICION_RECIBIDA`).
- En `GET /delivery/mis-entregas`, cada entrega trae `montoACobrar`: el efectivo que el repartidor debe cobrar en la puerta
  (ausente si el pedido ya está pagado, por ejemplo una transferencia verificada).
- Una **transferencia sin verificar** en caja no se asigna (`POST /delivery/asignaciones` responde 422) ni se entrega: la
  validación ocurre **antes** de comprobar el PIN, así que no gasta intentos del cliente.
- Permisos nuevos (migración `V28`): `pagos:rendiciones` a `ADMIN` y `CAJERO`; `pagos:rendiciones-ver` a `ADMIN`, `CAJERO` y
  `MESERO`. A los usuarios con permisos explícitos se los asigna el administrador.

### Domicilio: envío para entrega y PIN de entrega

Cuando cocina deja un pedido a domicilio `LISTO`, cocina o mesero lo **envían para entrega** y pasa a
`ENVIADO`. Cada domicilio tiene un **PIN de 4 dígitos** que solo conoce el cliente: se genera al confirmar
el pedido y el cliente se lo dirá al repartidor al recibirlo.

| Operación | Endpoint | Permiso |
|---|---|---|
| Enviar para entrega (`LISTO` → `ENVIADO`) | `POST /api/v1/clientes/pedidos/{codigo}/despachar` | `pedidos:despachar` |
| Pedidos para el mostrador, incluidos los domicilios | `GET /api/v1/clientes/operacion/pedidos?estado=&entrega=DOMICILIO` | `pedidos:retiro-mostrador` o `pedidos:despachar` |
| El cliente consulta su PIN | `GET /api/v1/clientes/pedidos/{codigo}/pin-entrega` | `clientes:historial-ver` |

Reglas:

- `despachar` solo aplica a un pedido de **domicilio** que está `LISTO`; un retiro o un pedido que aún no está
  listo responde **422**. Es **idempotente** (repetirlo responde 200) y avisa al cliente por su canal en vivo.
  Es **opcional**: el pedido entra a la bolsa de repartidores apenas está `LISTO`, y la app móvil ya no lo llama.
  El permiso `pedidos:despachar` lo tienen `COCINA`, `MESERO` y el administrador (migración `V25`); a los
  usuarios con permisos explícitos se lo asigna el administrador.
- `pin-entrega` responde `{pin, bloqueado}` y **solo al dueño** del pedido (otro cliente recibe **404**, sin
  revelar que el código existe). Solo existe mientras el domicilio está en curso (`CONFIRMADO`,
  `EN_PREPARACION`, `LISTO` o `ENVIADO`); en un retiro o en un pedido ya entregado responde **404**.
- El PIN **no aparece** en el resumen del pedido, en el canal en vivo, en el historial, en la lista del
  mostrador ni en la información que ve el repartidor o el administrador.
- Máximo **5 intentos** fallidos: al quinto el PIN queda bloqueado y ya no se acepta ni el correcto hasta que el
  administrador lo restablezca. El intento fallido se cuenta en una transacción propia y con una sola
  sentencia, de modo que no se puede saltar el límite con peticiones simultáneas ni revirtiendo la operación.
- El retiro en mostrador **no lleva PIN**.

El repartidor toma el pedido enviado y lo entrega con el PIN (ver [Delivery](#delivery-reparto-a-domicilio));
el administrador puede restablecer un PIN bloqueado.

### Delivery (reparto a domicilio)

Un pedido a domicilio que cocina dejó `LISTO` y cocina o mesero **enviaron para entrega** (`ENVIADO`) puede
**tomarlo un repartidor habilitado** por su cuenta; el administrador conserva la **asignación manual** (acepta
pedidos `LISTO` o `ENVIADO`). El repartidor agrupa sus pedidos en un **recorrido** (individual o de varias
entregas), lo inicia, entrega con el **PIN** que le dice el cliente y finaliza. Después el **cliente confirma la
recepción** (doble confirmación). El estado de reparto es **logístico** y distinto del estado del pedido. Las rutas las calcula el backend con OpenRouteService (ORS):
si el proveedor no está disponible, no hay clave o el restaurante no tiene origen configurado, responde
**503** (`rutas-no-disponibles`) en lugar de inventar un resultado. El destino de cada parada son las
coordenadas que el cliente marcó y quedaron guardadas en la dirección del pedido; solo si el pedido no las
tiene se geocodifica el texto de la dirección con ORS.

**Repartidores** (`/api/v1/delivery/repartidores`, permiso `delivery:repartidores-gestionar`)

| Operación | Endpoint |
|---|---|
| Listar con su estado operativo | `GET /api/v1/delivery/repartidores` |
| Listar solo los habilitados | `GET /api/v1/delivery/repartidores/habilitados` |
| Habilitar (solo usuarios con rol `DELIVERY`) | `POST /api/v1/delivery/repartidores/{usuarioId}/habilitar` |
| Suspender | `POST /api/v1/delivery/repartidores/{usuarioId}/suspender` |

**No hay auto-registro de repartidores** (el endpoint `registro-repartidor` se eliminó): el administrador crea la
cuenta con `POST /api/v1/usuarios` (`rolCodigo: "DELIVERY"`, `celular` obligatorio) y la entrega al repartidor. La
cuenta nace con el correo verificado y el repartidor `HABILITADO`. El administrador también la edita
(`PUT /api/v1/usuarios/{id}`, incluido `celular`), fija su contraseña (`PATCH /api/v1/usuarios/{id}/password`, cierra
las sesiones abiertas) y la desactiva (`PATCH /api/v1/usuarios/{id}/estado`). El repartidor puede recuperar su
contraseña por correo como un cliente; las cuentas de otros roles deben contactar al administrador.

Estados: `PENDIENTE` → `HABILITADO` ⇄ `SUSPENDIDO`; `PENDIENTE` solo lo tienen las cuentas antiguas auto-registradas
que nunca se habilitaron (el listado las incluye aunque no tengan registro operativo, con `id` nulo). El estado
operativo es independiente del rol: solo un repartidor `HABILITADO` puede operar. Suspender se rechaza con 422 si el
repartidor tiene entregas activas (`ASIGNADA` o `EN_RUTA`): hay que reasignarlas o terminarlas antes. El listado
devuelve `{id, usuarioId, username, nombre, celular, estado, habilitadoPor, habilitadoAt}`. Un repartidor suspendido
recibe 422 con un mensaje que incluye «suspendida», y la app móvil muestra el aviso correspondiente.

**Asignaciones** (`/api/v1/delivery/asignaciones`, permiso `delivery:asignaciones-gestionar`)

| Operación | Endpoint |
|---|---|
| Pedidos a domicilio `LISTO` o `ENVIADO` sin asignación activa | `GET …/pendientes-de-asignar` |
| Asignar un pedido | `POST …` `{pedidoClienteId, repartidorId}` |
| Asignar varios al mismo repartidor | `POST …/lote` `{pedidoClienteIds[], repartidorId}` |
| Reasignar a otro repartidor | `POST …/{pedidoClienteId}/reasignar` `{repartidorId}` |
| Estados de reparto (filtros `estado`, `repartidorId`) | `GET …` |
| Restablecer el PIN de entrega de un pedido (nuevo PIN, intentos en cero) | `POST …/{pedidoClienteId}/restablecer-pin` → 204 |

Reglas: el pedido debe ser de `DOMICILIO` y estar `LISTO` o `ENVIADO`; el repartidor debe estar `HABILITADO`; un pedido
tiene **una sola asignación activa** (otra simultánea responde **409**); solo se reasigna una asignación
`ASIGNADA` (si ya salió a ruta o se entregó, **422**); el lote no admite pedidos repetidos. **Restablecer el
PIN** queda auditado y **no devuelve** el PIN nuevo: solo lo ve el cliente en su app.

**Repartidor** (`/api/v1/delivery`, permisos `delivery:mis-entregas` y `delivery:recorrido-operar`)

| Operación | Endpoint |
|---|---|
| Sus asignaciones activas y recorridos abiertos | `GET /mis-entregas` |
| Domicilios listos o enviados que puede tomar (`delivery:mis-entregas`) | `GET /pedidos-disponibles` |
| Tomar un pedido listo o enviado | `POST /pedidos/{pedidoClienteId}/tomar` |
| Soltar un pedido que tomó y aún no sacó a ruta | `POST /pedidos/{pedidoClienteId}/soltar` → 204 |
| Ruta restaurante → destino de una asignación | `POST /rutas/individual` `{asignacionId}` |
| Ruta de recogida (su GPS → restaurante) | `POST /rutas/recogida` `{lat, lng}` |
| Orden propuesto para varias entregas | `POST /rutas/optimizar` `{asignacionIds[], criterio}` |
| Crear un recorrido | `POST /recorridos` `{tipo, asignacionIds[], criterio}` |
| Iniciar un recorrido | `POST /recorridos/{id}/iniciar` |
| Recalcular desde su ubicación actual | `POST /recorridos/{id}/recalcular` `{lat, lng}` |
| Marcar la parada entregada, con el PIN del cliente | `POST /paradas/{id}/entregada` (alias `/he-llegado`) `{pin}` |
| Registrar una incidencia | `POST /paradas/{id}/incidencia` `{motivo}` |
| Finalizar el recorrido | `POST /recorridos/{id}/finalizar` |
| Historial de recorridos | `GET /recorridos/historial` |

Reglas: todo requiere un repartidor `HABILITADO` (si no, **422**) y solo ve y opera lo **suyo** (**403** si no
le pertenece). `tipo` es `INDIVIDUAL` (exactamente un pedido) o `MULTIPLE` (al menos dos); `criterio`,
`DURACION` o `DISTANCIA`. Solo entran a un recorrido asignaciones propias `ASIGNADA` y sin recorrido. Al
**iniciar**, el recorrido pasa a `EN_CURSO` y sus asignaciones a `EN_RUTA`. **Marcar entregada** exige el `pin` de
4 dígitos del cliente y deja la parada y la asignación `ENTREGADA`, el **pedido `ENTREGADO`** y avisa al cliente
por su canal en vivo. Es **idempotente**: si la parada ya está entregada, repetirla (cabecera opcional
`Idempotency-Key`) devuelve el estado actual **sin pedir el PIN**, por eso la app puede reintentar. Una **incidencia**
exige motivo y deja la parada y la asignación `FALLIDA`. **Finalizar** solo es posible si ninguna parada sigue
`PENDIENTE`. Recalcular solo aplica a un recorrido en curso.

Tomar, soltar y el PIN:

- `pedidos-disponibles` es la **bolsa de repartidores**: los domicilios `LISTO` o `ENVIADO` sin repartidor (entran apenas
  cocina los marca listos; una transferencia sin verificar en caja queda fuera hasta que se cobre), con **lo mínimo para decidir**: código,
  **primer nombre**, dirección y su punto en el mapa. No incluye teléfono, apellidos, referencia ni PIN; esos
  datos aparecen en *mis entregas* una vez tomado.
- `tomar` crea la asignación a nombre del repartidor. **422** si el pedido no es un domicilio `LISTO` o `ENVIADO`, si es una transferencia
  sin verificar en caja o si ya
  tiene el **tope de pedidos sin entregar** (asignados o en ruta; 3 por defecto, `DELIVERY_MAX_ASIGNACIONES_ACTIVAS`);
  **409** si otro repartidor lo tomó antes (solo uno gana).
- `soltar` libera un pedido propio mientras esté `ASIGNADA` y fuera de un recorrido: la asignación pasa a
  `REASIGNADA` y el pedido vuelve a estar disponible. De otro repartidor, **403**; en otro estado, **422**.
- El **PIN** debe tener 4 dígitos. Si falta o está mal formado, **422** sin gastar un intento. Si es incorrecto,
  **422** ("PIN incorrecto. Te quedan N intentos") y el intento queda contado aunque la petición falle. Al
  quinto fallo el PIN queda **bloqueado** (**422** incluso con el PIN correcto) hasta que el administrador lo
  restablezca.

**Confirmaciones**

| Operación | Endpoint | Permiso |
|---|---|---|
| El cliente confirma la recepción de su pedido | `POST /api/v1/clientes/pedidos/{codigo}/confirmar-recepcion` | `clientes:pedido-confirmar` |
| Seguimiento de la entrega (fase logística y confirmación) | `GET /api/v1/clientes/pedidos/{codigo}/seguimiento` | `clientes:historial-ver` |
| Entregas confirmadas por el repartidor y pendientes del cliente | `GET /api/v1/delivery/confirmaciones/pendientes` | `delivery:confirmacion-resolver` |
| Resolver una entrega pendiente (con motivo, auditado) | `POST /api/v1/delivery/confirmaciones/{paradaId}/resolver` `{motivo}` | `delivery:confirmacion-resolver` |

El cliente solo puede confirmar cuando el repartidor ya confirmó (si no, **422**) y solo sobre su propio
pedido. Fases de la confirmación: `SIN_CONFIRMAR`, `PENDIENTE_CONFIRMACION_CLIENTE`, `VERIFICADA` (confirman
ambos o el administrador la resolvió) y `FALLIDA`. El seguimiento distingue la fase logística (`SIN_ASIGNAR`,
`ASIGNADO`, `EN_CAMINO`, `ENTREGADO_POR_REPARTIDOR`, `FALLIDA`).

**Ubicación del restaurante y geocodificación** (permiso `delivery:config-gestionar`)

- `GET /api/v1/delivery/config-restaurante`: dirección y coordenadas del restaurante, el **origen** de todas
  las rutas.
- `PUT /api/v1/delivery/config-restaurante/direccion` `{direccion}` (hasta 200 caracteres): intenta
  geocodificarla con ORS; si no la resuelve, queda pendiente de marcarla en el mapa. Cambiar la dirección
  **invalida** las coordenadas anteriores.
- `PUT /api/v1/delivery/config-restaurante/coordenadas` `{lat, lng}`: fija el punto marcado por el
  administrador en el mapa (origen `MANUAL`).
- `GET /api/v1/clientes/geocodificar?texto=` (`clientes:carrito-gestionar`): candidatos
  `{descripcion, lat, lng}` para el checkout del cliente.

#### Zona de cobertura a domicilio

El administrador puede fijar un radio en kilómetros medido en línea recta desde el restaurante, dibujar una o
varias zonas personalizadas o desactivar los domicilios. El panel web publica el borrador al guardar la cobertura.

| Operación | Endpoint | Permiso |
|---|---|---|
| Configurar cobertura | `PUT /api/v1/delivery/config-restaurante/cobertura` `{tipoCobertura, radioKm?, zonasGeojson?}`. Tipos: `DESACTIVADA`, `RADIO`, `POLIGONO`, `NO_CONFIGURADA`. Compatibilidad: `{radioKm}`. | `delivery:config-gestionar` |
| Condiciones de entrega para el checkout | `GET /api/v1/clientes/entrega/condiciones` → `{recargoDomicilio, tipoCobertura, entregasHabilitadas, radioKm?, origenLat?, origenLng?, zonasGeojson?, metodosPagoHabilitados}` | `clientes:carrito-gestionar` |
| Comprobar cobertura de un punto | `GET /api/v1/clientes/entrega/cobertura?lat=&lng=` o `POST /api/v1/clientes/entrega/cobertura` `{latitude, longitude}` → `{available, reason, message, dentro, distanciaKm?, radioKm?}`. Reasons: `WITHIN_COVERAGE`, `OUTSIDE_COVERAGE`, `DELIVERY_DISABLED`, `COVERAGE_NOT_CONFIGURED`, `INVALID_LOCATION`. | `clientes:carrito-gestionar` |
| Ruta vial estimada para el checkout | `POST /api/v1/clientes/entrega/ruta` `{lat, lng}` → `{geometria, distanciaM, duracionS, origenLat, origenLng}` | `clientes:carrito-gestionar` |

La ruta estimada usa la ubicación configurada del restaurante y el destino del cliente. ORS se consulta desde el
backend y su geometría se conserva en caché; la clave no se expone al cliente. Si ORS no está configurado, no hay
origen de restaurante o el proveedor no responde, la vista previa devuelve **503**; si el destino queda fuera de la
zona activa, devuelve **422**. Esto no sustituye la validación de cobertura al crear y confirmar el domicilio.

Reglas:

- La cobertura se configura por modalidad: `DESACTIVADA`, `RADIO` (radio máximo 0,01..500 km desde el restaurante), `POLIGONO` (una o varias zonas GeoJSON [lng, lat]) o `NO_CONFIGURADA`. `NO_CONFIGURADA` y `DESACTIVADA` no permiten domicilios.
- `RADIO` exige la ubicación del restaurante ya marcada y un radio positivo y finito. `POLIGONO` exige al menos una zona cerrada con 3 o más vértices distintos, coordenadas válidas y sin cruces en su propio contorno. Las zonas se normalizan a una `FeatureCollection` con un `Polygon` por contorno exterior. Cada cambio de cobertura queda auditado.
- La validación geográfica es centralizada en backend (Haversine para radio, point-in-polygon para polígonos; puntos sobre el borde cuentan como dentro). No se usa ORS para decidir cobertura.
- `condiciones` informa recargo y modalidad; `zonasGeojson`/radio/origen solo cuando hay cobertura activa. `POST/GET .../cobertura` devuelve `available`, `reason`, `message` y mantiene `dentro` por compatibilidad.
- En `POST .../cobertura`, si falta una coordenada, y en `GET/POST .../cobertura`, si latitud está fuera de `[-90, 90]` o longitud fuera de `[-180, 180]`, la evaluación responde `available: false` con `reason: INVALID_LOCATION` y el mensaje de ubicación inválida.
- La zona se aplica **al crear y al confirmar** un pedido a domicilio (incluido flujo tablet). Si la cobertura rechaza el punto, responde **422** con `code` (`OUTSIDE_COVERAGE`, `DELIVERY_DISABLED`, `COVERAGE_NOT_CONFIGURED`, `INVALID_LOCATION`). El retiro no depende de la zona.
- Si cambia la dirección del restaurante, sus coordenadas se invalidan y debe volver a marcarse la ubicación antes de usar cobertura dependiente del origen.

**Estados**

| Concepto | Valores |
|---|---|
| Asignación | `ASIGNADA`, `EN_RUTA`, `ENTREGADA`, `FALLIDA`, `REASIGNADA` |
| Recorrido | `PLANIFICADO`, `EN_CURSO`, `FINALIZADO`, `CANCELADO` |
| Parada | `PENDIENTE`, `ENTREGADA`, `FALLIDA` |
| Repartidor | `PENDIENTE`, `HABILITADO`, `SUSPENDIDO` |

Comportamiento actual y límites: al entregar con el PIN correcto, el **pedido** pasa a `ENTREGADO`; la doble
confirmación (`VERIFICADA`) es un concepto aparte y sigue dependiendo de que el cliente confirme. El recargo de
domicilio es fijo (`DELIVERY_RECARGO_DOMICILIO`). La cola de entregas sin conexión de la app se retira con el PIN
(sin conexión no se puede verificar).

### Imágenes y videos del catálogo

`POST /api/v1/productos/{id}/imagen` recibe `multipart/form-data` con el campo
`archivo`. Requiere el permiso `catalogo:gestionar`; admite imágenes o videos de
hasta 50 MB. El backend envía el archivo por WebDAV (`PUT` con Basic Auth) al servidor
de archivos propio (VM alcanzable por Tailscale) y persiste la URL pública
(`APP_MEDIA_PUBLIC_URL` + `/productos/<uuid>-<nombre>`) en `producto.imagenUrl`. Si el
producto tenía una imagen en ese mismo servidor, se elimina (`DELETE`) al confirmarse el
reemplazo; las imágenes de otros orígenes (VM anterior, R2, URLs externas) se conservan.
Sin el servidor configurado responde 422 «El almacenamiento de archivos no está
configurado»; si el servidor rechaza o no responde, 422 «No se pudo subir el archivo». Los espacios y caracteres
especiales del nombre del archivo se codifican en la URL generada.

Las URLs históricas `GET/HEAD /api/v1/archivos/{id}/contenido` se mantienen para
archivos vinculados antes del cambio de almacenamiento y redirigen a la base
pública indicada por `ARCHIVOS_LECTURA_URL`.

Configura `APP_MEDIA_UPLOAD_URL`, `APP_MEDIA_PUBLIC_URL`, `APP_MEDIA_USUARIO` y
`APP_MEDIA_CLAVE` únicamente en el entorno del backend. El navegador sube el archivo a
la API; las credenciales del servidor de archivos nunca se envían al cliente.

## Roles

Los roles viven en categorías y lo que el panel puede hacer con cada uno son
**banderas de la base de datos** (`roles.asignable_por_admin`, `roles.configurable`,
`roles.origen`), no listas en el código.

| Categoría | Subroles | Asignable | Configurable | Origen |
|---|---|---|---|---|
| `ADMIN` | — | no | no | `ADMIN` |
| `EMPLEADO` | `MESERO`, `CAJERO`, `COCINA` | sí | sí | `ADMIN` |
| `EMPLEADO` | `IMPRESION` (cuenta técnica) | sí | **no** | `ADMIN` |
| `CLIENTE` | — | no | no | `AUTO_REGISTRO` |
| `DELIVERY` | — | no | no | `AUTO_REGISTRO` |

- `GET /api/v1/usuarios/roles` → taxonomía: `{categorias:[{codigo,descripcion,roles[]}], roles[]}`.
  Cada rol trae `categoria`, `asignablePorAdmin`, `configurable`, `origen` y sus `permisos` por defecto.
- `GET /api/v1/usuarios/permisos` → catálogo de funcionalidades para el checklist del panel.
- El administrador asigna funcionalidades por usuario solo en los roles **configurables**
  (`MESERO`, `CAJERO`, `COCINA`); en ellos, los permisos explícitos reemplazan a los del rol.
  Los roles **no configurables** (`ADMIN`, `IMPRESION`, `CLIENTE`, `DELIVERY`) siempre usan los
  permisos predeterminados del rol. Cualquier permiso explícito residual en esos usuarios se ignora,
  incluso si quedó tras una modificación externa del rol.
- Crear o cambiar a un rol **no asignable** se rechaza con **422**
  (`urn:problem:restaurante:regla-de-negocio`); un rol no configurable con permisos
  explícitos, también.
- **Permisos de operación por defecto** (migración `V22`):
  - `COCINA`: `catalogo:ver`, `comandas:ver`, `comandas:reenviar`, `pedidos:estado-preparacion`,
    `pedidos:estado-listo` y `pedidos:retiro-mostrador`. No cobra, no ve caja ni reportes y no crea pedidos.
  - `MESERO`: además de los que ya tenía, `pedidos:estado-preparacion`, `pedidos:entregar`,
    `pedidos:retiro-mostrador` y `comandas:reenviar`: puede hacer las mismas acciones que la cocina.
  - `COCINA` y `MESERO` también reciben `pedidos:despachar` (migración `V25`) para enviar domicilios a entrega.
  - `DELIVERY`: `delivery:mis-entregas` y `delivery:recorrido-operar` (migración `V13`); el estado
    operativo `HABILITADO` se valida por separado.
  - Los usuarios con permisos **explícitos** (p. ej. cocineros que la migración `V10` dejó como `MESERO`) no
    reciben estos permisos solos: el administrador debe marcárselos o reasignarlos a `COCINA`. Los permisos
    de un rol llegan a una sesión abierta cuando renueva su token o vuelve a iniciar sesión.
- **Rol `IMPRESION` y reimpresión del cajero** (migración `V29`): `IMPRESION` es la cuenta técnica del agente local
  que imprime las comandas; no es para personal. Es asignable por el administrador pero **no configurable**, y su
  único permiso es `comandas:ver` (lista y confirma las órdenes de impresión pendientes): no reimprime ni cobra.
  `CAJERO` recibe `comandas:reenviar` para reimprimir comandas desde la web.
- `ADMIN` es una cuenta única (la que se siembra); `CLIENTE` nace por auto-registro desde la app y `DELIVERY` lo
  crea el administrador desde el panel (V38; no admite permisos personalizados).

## Versionado y errores

- Versionado en ruta `/api/v1`.
- Errores `ProblemDetail` RFC 7807 (`type: urn:problem:restaurante:*`, `title`, `detail`, `path`, `fieldErrors`).
- Códigos: `401` no autenticado, `403` acceso denegado, `409` conflicto (código duplicado, idempotencia distinta, `DataIntegrityViolation`/`@Version`), `422` regla de negocio.

## Dinero

Siempre `Money` (`com.restaurante.shared.domain.Money:23`) — `NUMERIC(12,2)`, `SCALE 2 HALF_UP`, nunca `double`.

## WebSocket (RF-43)

`@SubscribeMapping("/topic/pedido/{codigo}")` → `PedidoClienteSPI` en vivo (STOMP, agente local imprime vía `outbox`).

## OpenAPI

`springdoc-openapi` 3.1.1, `spring-boot-starter-webmvc` + `spring-boot-starter-jackson` (Jackson 3 `tools.jackson`). Ver `backend/src/main/resources/application.yml:23` (`springdoc.swagger-ui.path`).

```bash
curl http://localhost:8080/v3/api-docs | jq .info.title
open http://localhost:8080/swagger-ui.html
```

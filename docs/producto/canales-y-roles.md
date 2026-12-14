# Canales y roles

Quién hace qué y en qué interfaz. Describe lo que el sistema hace **hoy**; lo que aún no existe se marca como
pendiente. Los permisos exactos están en la [API](../api/README.md).

## Dos canales

- **Web** ([`frontend`](../../frontend/README.md)): **administrador**, **cajero** y **cocina**. Admin/cajero usan el panel administrativo; cocina usa un entorno web operativo dedicado (`/cocina` Resumen y `/cocina/comandas` KDS). Una cuenta de otro rol que inicia sesión en la web recibe un aviso y se cierra su sesión.
- **Aplicación móvil** ([`mobile`](../../mobile/README.md)): cliente, mesero, cocina y repartidor. Al iniciar sesión, cada usuario entra a su pantalla según sus permisos. La cocina puede operar desde web o móvil.

## Matriz de roles

| Rol | Interfaz | Qué hace |
|---|---|---|
| **Administrador** | Web | Usuarios y roles, productos y catálogo, **mesas y zonas**, reportes, finanzas, auditoría, aprobación de anulaciones, cuentas y caja, **asignación de repartidores** y entregas, monitor de pedidos y de comandas (con reimpresión). |
| **Cajero** | Web | Cobro de cuentas, caja (apertura, egresos y cierre), comprobantes, reportes y finanzas, aprobación de anulaciones, consulta de pedidos y comandas, y reimpresión de comandas. |
| **Mesero** | Móvil | Elige la mesa por zona y toma el pedido; pestaña **Cocina** (marca las comandas como la cocina); pestaña **Listos** (entrega a la mesa los pedidos servidos, entrega los pedidos de retiro y **envía los domicilios a entrega**). |
| **Cocina** (rol `COCINA`) | Web y móvil | **Web `/cocina` y `/cocina/comandas`**: resumen operativo y tablero KDS (FIFO, filtros por tipo/área, temporizadores/alertas, iniciar preparación, marcar lista, enterado de cancelaciones, **reimprimir comandas**, actualización periódica). **Móvil**: comandas y mostrador (retiro/envío a domicilio). |
| **Agente de impresión** (identidad técnica `IMPRESION`) | Ninguna (programa local) | Programa local que imprime las comandas: consulta y confirma las órdenes pendientes. Se autentica con una clave propia (`X-Agente-Clave`), no con un usuario; la clave solo vale para los endpoints de impresión. No es personal: no reimprime ni cobra, y el rol no se asigna desde el panel. |
| **Repartidor** | Móvil | Pestaña **Disponibles** (toma los domicilios apenas están listos) y **Mis entregas** (lo tomado o asignado, recorridos individuales o de varias entregas con rutas, incidencias, **entrega con el PIN del cliente**). La app muestra su sección por el rol `DELIVERY`; las operaciones requieren permisos de reparto y habilitación operativa. La cuenta la **crea el administrador** (no hay auto-registro): se la entrega al repartidor, controla su contraseña y puede editarla, **suspenderla**/habilitarla (rotación de personal) o desactivarla. |
| **Cliente** | Móvil | Menú, pedidos para **retirar** o a **domicilio**, seguimiento, historial, direcciones y métodos de pago; en un domicilio ve su **PIN de entrega**. |

La cocina la pueden hacer el rol `COCINA` y el `MESERO`: ambos tienen los permisos de operación de comandas y de entrega de retiro. El rol `COCINA` puede operar desde web o móvil; el mesero opera desde móvil y además toma pedidos y entrega a las mesas.

## Cómo se cruzan en una jornada

**Pedido en el salón.** El mesero lo toma en la app (mesa por zona) → llega como comandas por área y se imprime →
cocina o mesero marcan preparación y listo → el mesero lo entrega a la mesa (*Listos*) → el cajero cobra en la web,
la cuenta se cierra y la mesa vuelve a *Libre*.

**Pedido de la app para retirar.** El cliente lo pide → llega a cocina → cocina o mesero lo dejan listo → el cliente
**paga en caja** (efectivo o transferencia; el cajero lo cobra en la web) → el mostrador se lo entrega (sin PIN).
El mostrador no entrega un retiro que no esté pagado.

**Pedido de la app a domicilio.** El cliente lo pide (y ve su PIN de 4 dígitos) → cocina lo deja listo → si pagó
por **transferencia**, el cajero la **verifica** en caja → cocina o mesero lo **envían para entrega** (`ENVIADO`) → un repartidor lo **toma** desde *Disponibles* (o el administrador
lo **asigna** desde la web, *Entregas*) → el repartidor arma su recorrido y, al llegar, el cliente le dice su PIN y
el repartidor lo teclea: el pedido pasa a `ENTREGADO` → el cliente confirma la recepción (doble confirmación:
repartidor y cliente). Si el PIN se bloquea por 5 intentos fallidos, el administrador lo **restablece** en la web.
El repartidor puede **soltar** un pedido que tomó mientras no haya salido a ruta, y tiene un tope de pedidos sin
entregar. **Si se paga en efectivo, el repartidor cobra en la puerta** y debe **rendir ese dinero al cajero**: el
cajero ve en la web lo que cada repartidor debe y solo lo marca pagado cuando recibe el efectivo (entonces entra a
la caja). El repartidor y el mesero ven cuánto debe cada repartidor.

## Transiciones de rol y canal autorizado

- El registro público desde la aplicación móvil crea inicialmente una cuenta con rol **CLIENTE**.
- El **canal de registro no determina permanentemente** los canales autorizados. La autorización de canal se resuelve por el **rol vigente** y los **permisos efectivos** del usuario, junto con el estado activo de la cuenta.
- Un administrador autorizado puede cambiar un rol asignable (por ejemplo, CLIENTE → COCINA/CAJERO/MESERO según reglas vigentes). El administrador crea las cuentas de **repartidor** (rol `DELIVERY`, con celular obligatorio) desde Usuarios y Roles. No se habilita asignación de roles no permitidos por política (ADMIN, CLIENTE, identidades técnicas).
- Al cambiar el **rol o los permisos**, el backend invalida al instante los accesos emitidos (versión de sesión JWT), pero la sesión se renueva con el acceso nuevo: la app móvil lleva al usuario a su pantalla sin volver a iniciar sesión, y si el rol nuevo es de la web (administrador o cajero) cierra la sesión con un aviso. La web relee la cuenta al renovar el acceso: si el rol nuevo es del móvil cierra la sesión con aviso, y si cambian los permisos ajusta las rutas a las que entra.
- Al **desactivar** la cuenta o cambiarle la contraseña se revocan además los refresh tokens: el usuario sale de la sesión. La app móvil lo detecta en unos segundos y muestra el motivo en el inicio de sesión.
- La identidad del usuario (id, credenciales, correo/nombre) y el historial/relaciones de negocio se conservan. Un perfil de cliente histórico no impide un rol operativo posterior cuando el modelo lo permite.
- Si una cuenta promovida no entra a web: verificar rol persistido en Usuarios y Roles, permisos efectivos, estado activo, y pedir nuevo inicio de sesión tras el cambio.

## Pendiente

- **Reportes y finanzas** todavía no incluyen los cobros de los pedidos de la app (aunque sí están en los movimientos de
  caja).
- **Tarjeta:** pendiente de la pasarela de pagos (Datafast u otra).
- **Cierre de cuentas sin cobro** y **anulaciones posteriores al cobro:** reglas pendientes de definir.
- **Actualización automática de estados** por tiempo estimado, para no depender de que alguien los marque a mano.

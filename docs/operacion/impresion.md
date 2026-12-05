# Impresión de comandas

Documento de operación de la impresión de comandas: instalación y operación del agente local (`print-agent/`), formato del ticket y qué hacer cuando una comanda no se imprime. La cola y los reintentos viven en el backend; el agente solo consulta, imprime y confirma. Instalación y solución de problemas del agente están al final de este documento ([ir a Agente de impresión](#agente-de-impresión)).

## Frontera entre backend y agente local

El backend de producción corre en Render y conserva la cola de impresión, pero
Render no puede enviar trabajos a la impresora USB conectada al punto de venta.
El `print-agent` debe ejecutarse en el PC Windows que tiene instalada la cola
de impresión; no se despliega como otro servicio en Render.

La clave del agente configurada como `AGENTE_IMPRESION_CLAVE` en el entorno
Render debe coincidir con `AGENTE_CLAVE` del `print-agent/.env` local. Mantén
ambos valores secretos y no los incluyas en el repositorio. En la configuración
local, `BACKEND_URL` debe apuntar al backend Render y `IMPRESORA_POR_DEFECTO`
debe usar el nombre exacto de la cola Windows.

El backend está desplegado y la variable de clave está configurada en Render;
el agente preparado en `print-agent/.env` aún no se ha iniciado en el PC del
punto de venta. La operación física de impresión queda pendiente hasta iniciar
el agente en ese equipo y comprobar la cola conectada.

## Cómo se ve el ticket

Impresora térmica de 58 mm (modelo POS58C3 en la instalación actual; cola de Windows `Restonia-Termica.`, controlador Generic / Text Only): 32 columnas en tamaño normal (16 en doble tamaño), ESC/POS genérico, tabla de caracteres CP858 (`ESC t 19`). El ticket no lleva precios. El número de comanda va con ceros a 4 dígitos y la fecha como `dd/MM/yyyy HH:mm` en la zona horaria del equipo donde corre el agente. Un carácter que la tabla no puede representar se imprime como `?`.

Los extras salen cada uno en su línea con `+` y cada ingrediente removido con `- Sin ...`. El backend entrega varios extras (o ingredientes) de una línea como un solo texto separado por el carácter de control `U+001F`; el agente lo separa.

Ticket de cocina (salón):

```
|--------------------------------|
|            COCINA              |   <- doble tamaño, negrita
|             #0042              |   <- doble tamaño, negrita
| Mesa 5                         |
| Pedido P-100                   |
| 01/12/2026 18:30               |
| ------------------------------ |
| 2 x Hamburguesa Clásica        |   <- negrita
|   + Queso extra                |
|   + Tocino                     |
|   - Sin cebolla                |
|   Nota: bien cocida            |
| ------------------------------ |
|                                |   <- avance y corte (GS V 0)
```

Ticket de la app (el destino reemplaza a la mesa):

```
|            BARRA               |
|             #0043              |
| Domicilio                      |   <- o "Retirar"
| Pedido P-101                   |
| 01/12/2026 18:42               |
| ------------------------------ |
| 1 x Limonada                   |
```

Ticket de cancelación (aviso en doble alto bajo el número):

```
|            COCINA              |
|             #0042              |
|       *** CANCELADO ***        |   <- doble alto
| Mesa 5                         |
| ...                            |
```

Ticket de reimpresión (aviso bajo el número, el resto igual):

```
|            COCINA              |
|             #0042              |
|      *** REIMPRESION ***       |
| Mesa 5                         |
| ...                            |
```

Los nombres largos se parten sin cortar palabras y las líneas de continuación van sangradas; una palabra de más de 32 letras se corta en 32.

Orden sin detalle (la comanda ya no existe en el backend; llega sin tipo, canal ni líneas). Se imprime un ticket mínimo, sin mesa ni destino, y se corta:

```
|            COCINA              |
|             #0042              |
| Pedido P-100                   |
| 01/12/2026 18:30               |
| ------------------------------ |
| SIN DETALLE: la comanda ya no  |
| existe                         |
| ------------------------------ |
```

## Aviso "No se imprimió" y reimpresión (web)

La pantalla de comandas de la web muestra en cada tarjeta (órdenes y cancelaciones) el estado de impresión: **"Imprimiendo…"** (gris) mientras la orden está en cola y **"No se imprimió"** (rojo) cuando falló. Además, el encabezado muestra "N comandas sin imprimir" mientras haya alguna fallida. No se muestra nada cuando la comanda ya se envió a la impresora.

Quien tiene el permiso `comandas:reenviar` ve siempre el botón **Reimprimir** en la tarjeta. Qué hacer ante "No se imprimió": revisar que la impresora esté encendida, con papel y que el agente de impresión esté en ejecución; luego pulsar **Reimprimir**. La lista se refresca sola (cada 10 s y al reimprimir) y el aviso desaparece cuando la impresión se confirma. Quien no tiene el permiso ve el aviso pero debe pedir la reimpresión a un usuario que lo tenga.

## Agente de impresión

Es un programa Node 24+ que corre en el PC conectado a las impresoras. Cada `SONDEO_MS` (3 s) pide al backend las órdenes pendientes (las más antiguas primero, máximo 50), las imprime en ese orden y confirma cada una (`enviado`). Si una impresión falla, avisa al backend (`error` con el motivo); el backend la mantiene pendiente hasta 3 intentos y después la marca como fallida (la web muestra "No se imprimió"). Una orden con error espera `REINTENTO_MS` (5 s) antes de que el agente la vuelva a intentar y no bloquea a las demás. Si el backend no responde o hay un error de red, el agente lo registra y sigue en el siguiente ciclo; si el token vence (dura 1 h) vuelve a iniciar sesión solo.

> Estado de verificación: la lógica del agente (ciclo, errores, reintentos, re-login) tiene pruebas automáticas con un backend y una impresora simulados. La salida USB por Windows RAW está **verificada con hardware** (2026-12-04): la prueba local (`npm run prueba-local`) imprimió el ticket completo por la cola `Restonia-Termica.` (tildes, ñ y 32 columnas) y el agente, conectado al backend con la clave de agente, imprimió comandas reales de pedidos hechos desde la app. La salida COM por `serialport`, la impresora apagada y la tarea programada de Windows **siguen sin verificar**.

### Entrega al menos una vez y duplicados

El agente garantiza entrega "al menos una vez": una orden se confirma (`enviado`) solo después de imprimirse. Si el agente se reinicia o se finaliza a la fuerza (por ejemplo, terminando la tarea programada) justo entre imprimir y confirmar, la orden sigue PENDIENTE en el backend y se vuelve a imprimir. El duplicado se reconoce porque lleva el mismo número de comanda (`#0042`) y es aceptable: es preferible a perder una comanda. Mientras el agente sigue vivo, una confirmación fallida solo se reintenta (no se reimprime); ese registro vive en memoria y se pierde al reiniciar.

Cada impresión queda en el log con su clase y destino, por ejemplo `Orden 28 impresa: NUEVA · comanda #6 · Área de Cocina · Mesa 3 · pedido VGV85G`. La clase es `NUEVA`, `REIMPRESIÓN` (la pidió alguien desde la web o el móvil) o `CANCELACIÓN`; el destino es la mesa, `Retiro` o `Domicilio`, y el pedido aparece abreviado a sus últimos 6 caracteres.

Un tiempo de espera puede producir un ticket duplicado si la impresora lo recibió pero tardó en responder; es aceptable y se reconoce por el mismo número de comanda. Ejemplos: el spooler de Windows aceptó el trabajo pero PowerShell se colgó y fue cancelado, o en COM un `write` ya iniciado no se puede cancelar. Si en COM el `open` termina después del timeout, el puerto se cierra de inmediato y no se escribe nada. Un error espontáneo del puerto (p. ej. dispositivo desconectado) se registra en el log y no cierra el agente.

### Tiempos de espera

Para que una impresora, un puerto o una conexión colgados no detengan toda la impresión, cada llamada al backend tiene un tope de `HTTP_TIMEOUT_MS` (10 s) y cada impresión de `IMPRESION_TIMEOUT_MS` (15 s; al vencer se cancela el proceso de PowerShell o se cierra el puerto COM). Un timeout de impresión se reporta al backend como error ("La impresora no respondió...") y sigue el flujo normal de reintentos; un timeout de red se trata como backend caído y el siguiente ciclo continúa.

### Antes de encender el agente por primera vez / antes de desplegar

> **No desplegar esta rama en la VM sin tener instalado el agente (o sin limpiar la cola).** Hasta ahora nadie confirmaba las órdenes de tipo `comanda`: todas las existentes siguen `PENDIENTE`. Sin agente, cada tarjeta de la web mostrará "Imprimiendo…" de forma permanente y el indicador de salud del outbox (`OutboxHealthIndicator`) quedará DOWN (más de 50 pendientes o más de 10 fallidas). Con agente, imprimiría todas las comandas antiguas (50 por ciclo, las más antiguas primero) antes de las nuevas.

1. Respaldo: pedirlo a quien administra la BD compartida (el repositorio ya no incluye scripts de respaldo; procedimiento pendiente de definir).
2. Contar las órdenes de comanda existentes (esquema en `V7__auditoria.sql`, tabla `auditoria.outbox`):

```sql
SELECT estado, count(*) FROM auditoria.outbox
WHERE tipo = 'comanda' AND estado IN ('PENDIENTE', 'FALLIDO')
GROUP BY estado;
```

3. Pasar las antiguas a `ENVIADO`, dentro de una transacción y acotado por tipo y por una fecha de corte (ajustar la fecha al momento de la instalación; las comandas posteriores sí deben imprimirse). Revisar el conteo y confirmar con `COMMIT` (o `ROLLBACK`):

```sql
BEGIN;
UPDATE auditoria.outbox
SET estado = 'ENVIADO', procesada_at = now(), error = 'descartada al instalar el agente'
WHERE tipo = 'comanda'
  AND estado IN ('PENDIENTE', 'FALLIDO')
  AND creada_at < TIMESTAMPTZ '2026-12-02 00:00:00-05';
-- comprobar "UPDATE n" y repetir el SELECT del paso 2
COMMIT;
```

La sentencia se comprobó con `BEGIN ... ROLLBACK` en la base de desarrollo (sin filas `comanda`, por lo que no modificó nada); no se ha ejecutado en la base real.

### Instalación

1. Instalar Node 24 o superior en el PC de la impresora.
2. Instalar la impresora en Windows y anotar su nombre exacto (Configuración > Impresoras) o su puerto COM.
3. Generar la clave del agente (una sola vez): `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Quien administra el backend la define como `AGENTE_IMPRESION_CLAVE` en `backend/.env` y reinicia el backend; la misma clave va como `AGENTE_CLAVE` en el `.env` del agente. Se comparte por un canal privado, nunca por git. No hace falta crear ningún usuario: el rol técnico `IMPRESION` no se puede asignar desde el panel.
4. En la carpeta `print-agent/`: `npm ci`, copiar `.env.example` a `.env` y completarlo.
5. Probar con `npm start`; debe mostrar "Agente de impresión iniciado". Detener con Ctrl+C (termina la impresión en curso).

### `.env` y mapa de áreas

| Variable | Descripción | Defecto |
| --- | --- | --- |
| `BACKEND_URL` | URL base del backend, sin barra final | requerida |
| `AGENTE_CLAVE` | Clave del agente (= `AGENTE_IMPRESION_CLAVE` del backend); se envía en `X-Agente-Clave`, sin iniciar sesión | requerida |
| `AGENTE_USUARIO` | Opcional (modo anterior): inicia sesión con esa cuenta y `AGENTE_CLAVE` es su contraseña | opcional |
| `SONDEO_MS` | Intervalo de consulta | `3000` |
| `REINTENTO_MS` | Espera local antes de reintentar una orden fallida | `5000` |
| `HTTP_TIMEOUT_MS` | Tope de cada llamada al backend | `10000` |
| `IMPRESION_TIMEOUT_MS` | Tope de cada impresión | `15000` |
| `IMPRESORA_POR_DEFECTO` | JSON con la impresora general (cualquier área) | requerida si no hay `AREAS` |
| `AREAS` | JSON opcional `área -> destino` (excepciones por área) | opcional |

```
IMPRESORA_POR_DEFECTO={"tipo":"usb","valor":"Restonia-Termica."}
AREAS={"Barra":{"tipo":"com","valor":"COM3"}}
```

Decisión actual: una sola impresora general. Toda comanda sale por `IMPRESORA_POR_DEFECTO`, así que crear, renombrar o desactivar áreas (las administra el administrador desde la web) no pierde comandas. `tipo` es `usb` (valor: nombre exacto de la cola de Windows, `Get-Printer`, enviado en RAW) o `com` (valor: puerto serie). `AREAS` es opcional: la clave es el nombre del área exactamente como llega del backend (`areaNombre`, mayúsculas y tildes) y tiene prioridad sobre la impresora general. Si no hay impresora general ni entrada para el área, la orden no se descarta: se reporta como error indicando el área; se corrige en el `.env` y se reinicia el agente. El título del ticket es `COMANDA` y el área va en letras grandes. El `.env` real contiene la clave y no se sube al repositorio.

### Ejecutarlo al iniciar Windows

Opción sencilla con el Programador de tareas:

1. Abrir "Programador de tareas" > "Crear tarea".
2. General: nombre "Agente de impresión"; marcar "Ejecutar tanto si el usuario inició sesión como si no" (la impresora debe estar disponible para esa cuenta).
3. Desencadenadores: "Al iniciar el sistema" (o "Al iniciar sesión").
4. Acciones: "Iniciar un programa": programa `cmd.exe`, argumentos `/c npm start >> agente.log 2>&1`, "Iniciar en" la carpeta `print-agent`.
5. Configuración: "Si la tarea falla, reiniciar cada 1 minuto".

Para detenerlo, finalizar la tarea desde el Programador de tareas. Esta configuración tampoco se ha probado en el equipo del restaurante.

### Solución de problemas

- **Impresora apagada o desconectada** (*pendiente de verificar con la impresora real*): el agente registra "Falló la impresión: ..." y reintenta cada 5 s; al encender la impresora la orden sale sola. Tras 3 intentos fallidos el backend la marca como fallida y la web muestra "No se imprimió"; se recupera con **Reimprimir**.
- **Sin papel o tapa abierta** (*pendiente de verificar con la impresora real*): igual que el caso anterior; poner papel y, si ya se agotaron los intentos, pulsar **Reimprimir** en la web. Pendiente de validar con hardware si la impresora informa este estado al driver.
- **Riesgo conocido (impresora apagada)**: con la cola RAW del spooler de Windows, `WritePrinter` suele aceptar el trabajo aunque la impresora USB esté apagada; el agente lo confirmaría como `ENVIADO` y la web no avisaría (el ticket saldría al encender la impresora o se perdería si se purga la cola). Si al verificar ocurre esto, comprobar el estado de la impresora antes y después de enviar (`Get-Printer`: `PrinterStatus`, `WorkOffline`) o seguir el trabajo con `Get-PrintJob` hasta que salga de la cola, y fallar si no se imprime.
- **"Clave de agente rechazada (HTTP 401/403)"**: `AGENTE_CLAVE` no coincide con `AGENTE_IMPRESION_CLAVE` del backend, el backend no la tiene definida (o tiene menos de 32 caracteres: el filtro la ignora y lo avisa en su log) o no se reinició después de definirla. Con la clave el agente no inicia sesión, no hay token que renovar ni límite de logins; la clave no vence, y si se filtra se rota cambiándola en el backend y en el agente.
- **"Login rechazado" o "el servidor limita los intentos de inicio de sesión"** (solo en el modo anterior, con `AGENTE_USUARIO`): tras un login fallido el agente no vuelve a intentarlo antes de 30 s, luego 60 s, 120 s... hasta 5 min (se reinicia con un login correcto), para no agotar el límite de endpoints de autenticación del backend (5 por minuto por IP; login, refresh y recuperación comparten el límite). "Login rechazado (HTTP 401/403)" indica clave incorrecta o cuenta inactiva; "limita los intentos" (HTTP 429) indica que el límite del backend está agotado y se resuelve solo. Revisar `AGENTE_USUARIO` y `AGENTE_CLAVE`, y que la cuenta tenga el rol IMPRESION y esté activa. El token vence cada hora y el agente lo renueva solo; si el error persiste, probablemente cambió la clave.
- **Backend caído**: el log muestra "No se pudo consultar el backend"; el agente no se cierra y continúa cuando el backend vuelve. Revisar `BACKEND_URL` y la red.
- **"No hay impresora configurada para el área ..."**: definir `IMPRESORA_POR_DEFECTO` (o agregar el área en `AREAS` con nombre idéntico) y reiniciar el agente.
- **Comanda "No se imprimió" en la web**: confirmar que el agente esté en ejecución (tarea programada y `agente.log`), que la impresora esté encendida y con papel, y pulsar **Reimprimir**.

## Verificación con hardware (pendiente)

> **Sin verificar con hardware:** la salida COM (`serialport`), el comportamiento con la impresora apagada y la configuración del Programador de tareas solo se han probado con simulaciones. La salida USB y el formato del ticket sí están verificados (ver arriba). Lo que falta no debe darse por funcionando hasta completar la lista siguiente.

### Lista de verificación manual con la impresora

Con la impresora conectada por USB. Los pasos 1 a 3 están confirmados (2026-12-04); el resto sigue pendiente.

- [x] 1. Definir la clave del agente (`AGENTE_IMPRESION_CLAVE` en el backend y `AGENTE_CLAVE` en el agente). No se crea ningún usuario: el rol `IMPRESION` no se asigna desde el panel.
- [x] 2. Arrancar el agente con esa clave e `IMPRESORA_POR_DEFECTO` apuntando a la cola de la impresora.
- [x] 3. Pedido de salón con productos de varias áreas: sale una comanda por área, todas por la impresora general.
- [ ] 4. Pedido de la app a domicilio: sale el ticket con `Domicilio`.
- [ ] 5. Anular una línea y aprobarla: sale el ticket `*** CANCELADO ***`.
- [ ] 6. Apagar la impresora y confirmar un pedido: tras 3 intentos aparece "No se imprimió" en la web; encender la impresora y pulsar **Reimprimir**: sale con `REIMPRESION`.
- [ ] 6b. USB con la impresora apagada: la orden NO debe quedar `ENVIADO` (si el spooler acepta el trabajo y la orden queda `ENVIADO`, ver el riesgo conocido en "Solución de problemas": comprobar el estado de la impresora o seguir el trabajo con `Get-PrintJob`).
- [ ] 7. Parar el backend 30 s y volverlo a levantar: el agente se recupera sin reiniciarse.
- [ ] 8. Repetir el paso 3 por Bluetooth (salida COM) si con la impresora real la salida COM funciona.

## Pendiente: Fase 2

Fuera del alcance actual, pendiente de diseño y priorización:

- Pantalla de administración de impresoras en el dashboard: estado del agente (en línea, última consulta, errores recientes).
- Separación de comandas por impresora de área: mapa área -> impresora guardado en base de datos y editable desde la web, en lugar del `AREAS` del `.env` del agente.

# Agente de impresión de comandas

Programa local (Node 24+) que corre en el PC del restaurante: consulta al backend las órdenes de impresión pendientes, genera el ticket ESC/POS de 32 columnas y lo envía a la impresora térmica del área correspondiente. Detalle de operación, instalación como tarea de Windows y solución de problemas: [docs/operacion/impresion.md](../docs/operacion/impresion.md).

## Uso

```bash
cd print-agent
npm ci
cp .env.example .env   # editar valores (Windows: copy .env.example .env)
npm start
```

Otros scripts: `npm test` (pruebas), `npm run typecheck`.

### Prueba de impresión local (sin backend)

`npm run prueba-local -- "Nombre de la impresora"` imprime un ticket de ejemplo con el mismo código del agente (`construirTicket` y la salida USB por Windows RAW), para confirmar impresora, cola de Windows y caracteres antes de conectar el backend. El nombre debe ser exactamente el de la cola de Windows (`Get-Printer`). Con `-- "Nombre" simple` envía solo texto ASCII y el corte, para separar problemas de conexión de problemas de formato (tildes, tamaños).

## Configuración (`.env`)

| Variable | Descripción | Defecto |
| --- | --- | --- |
| `BACKEND_URL` | URL base del backend, sin barra final | requerida |
| `AGENTE_CLAVE` | Clave del agente: igual a `AGENTE_IMPRESION_CLAVE` del backend (32+ caracteres). El agente la envía en el encabezado `X-Agente-Clave`; no inicia sesión | requerida |
| `AGENTE_USUARIO` | Opcional (modo anterior): si se define, el agente inicia sesión con esa cuenta y `AGENTE_CLAVE` es su contraseña | opcional |
| `SONDEO_MS` | Cada cuánto consulta pendientes | `3000` |
| `REINTENTO_MS` | Espera local antes de reintentar una orden que falló | `5000` |
| `IMPRESORA_POR_DEFECTO` | JSON `{ "tipo": "usb" \| "com", "valor": "..." }`: impresora general para cualquier área | requerida si no hay `AREAS` |
| `AREAS` | JSON opcional `área -> destino` con excepciones por área | opcional |

`usb` es el nombre exacto de la cola de impresora de Windows (`Get-Printer`; se envía en modo RAW) y `com` es un puerto serie (`COM3`). Toda comanda sale por `IMPRESORA_POR_DEFECTO`, de modo que crear, renombrar o desactivar áreas en el sistema no pierde comandas. `AREAS` (clave = nombre del área tal como llega del backend) sirve para enviar un área concreta a otra impresora y tiene prioridad. Si no hay impresora general ni entrada para el área, la orden se reporta al backend como error con el nombre del área. Se necesita al menos una de las dos variables.

El `.env` real está git-ignorado: no se sube al repositorio.

Topes de espera: `HTTP_TIMEOUT_MS` (10000) para cada llamada al backend e `IMPRESION_TIMEOUT_MS` (15000) para cada impresión (PowerShell o puerto COM). Al vencer, la impresión cuenta como error (se reporta al backend y se reintenta) y una llamada HTTP como backend caído (sigue el siguiente ciclo).

## Entrega al menos una vez y duplicados

El agente garantiza entrega "al menos una vez": una orden se confirma (`enviado`) solo después de imprimirse. Si el agente se reinicia o se finaliza a la fuerza justo entre imprimir y confirmar, la orden sigue PENDIENTE en el backend y se vuelve a imprimir. El duplicado se reconoce porque lleva el mismo número de comanda (`#0042`) y es aceptable: es preferible a perder una comanda. (Mientras el agente sigue vivo, una confirmación fallida solo se reintenta, no se reimprime; ese registro vive en memoria y se pierde al reiniciar.)

Cada impresión queda en el log con su clase y destino, por ejemplo `Orden 28 impresa: NUEVA · comanda #6 · Área de Cocina · Mesa 3 · pedido VGV85G`. La clase es `NUEVA`, `REIMPRESIÓN` (la pidió alguien desde la web o el móvil) o `CANCELACIÓN`; el destino es la mesa, `Retiro` o `Domicilio`, y el pedido aparece abreviado a sus últimos 6 caracteres.

Un tiempo de espera puede producir un ticket duplicado si la impresora lo recibió pero tardó en responder; es aceptable y se reconoce por el mismo número de comanda. En COM, si el `open` termina después del timeout, el puerto se cierra de inmediato y no se escribe; un `write` ya iniciado no se puede cancelar. Un error espontáneo del puerto se registra en el log y no cierra el agente.

## Estructura

- `src/ticket.ts`: construye los bytes ESC/POS de una orden.
- `src/api.ts`: cliente del backend (login y re-login automático ante 401).
- `src/printers.ts`: salidas USB (Windows RAW vía PowerShell) y COM (`serialport`).
- `src/agente.ts`: ciclo de consulta, impresión, confirmación y reintentos.
- `src/index.ts`: arranque, sondeo sin solapar ciclos y apagado limpio (Ctrl+C).

> Verificado con hardware (2026-12-04): la salida USB (cola de Windows `Restonia-Termica.`, modo RAW) imprime el ticket completo (tildes, ñ y 32 columnas) y el agente imprimió comandas reales de pedidos hechos desde la app. La salida COM, la impresora apagada y la tarea programada de Windows siguen sin verificar. Las pruebas automáticas usan un backend y una impresora simulados.

> Riesgo conocido: con la cola RAW del spooler de Windows, `WritePrinter` puede aceptar el trabajo aunque la impresora USB esté apagada; el agente confirmaría `ENVIADO` sin que salga el ticket. Pendiente de verificar con la impresora real (ver `docs/operacion/impresion.md`: lista de verificación y solución de problemas).
>
> Login (solo en el modo anterior, con `AGENTE_USUARIO`): tras un login fallido el agente espera 30 s, 60 s, 120 s... (tope 5 min) antes de reintentar, para no agotar el límite de logins por IP del backend. Con la clave de agente no hay login.

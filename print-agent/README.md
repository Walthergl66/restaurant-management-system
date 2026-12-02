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

## Configuración (`.env`)

| Variable | Descripción | Defecto |
| --- | --- | --- |
| `BACKEND_URL` | URL base del backend, sin barra final | requerida |
| `AGENTE_USUARIO` / `AGENTE_CLAVE` | Cuenta con el rol `IMPRESION` | requeridas |
| `SONDEO_MS` | Cada cuánto consulta pendientes | `3000` |
| `REINTENTO_MS` | Espera local antes de reintentar una orden que falló | `5000` |
| `AREAS` | JSON `área -> destino` | requerida |

`AREAS` usa como clave el nombre del área tal como se llama en el sistema, y como valor `{ "tipo": "usb" | "com", "valor": "..." }`: `usb` es el nombre de la impresora instalada en Windows (se envía en modo RAW) y `com` es un puerto serie (`COM3`). Una orden de un área sin entrada se reporta al backend como error con el nombre del área.

El `.env` real está git-ignorado: no se sube al repositorio.

Topes de espera: `HTTP_TIMEOUT_MS` (10000) para cada llamada al backend e `IMPRESION_TIMEOUT_MS` (15000) para cada impresión (PowerShell o puerto COM). Al vencer, la impresión cuenta como error (se reporta al backend y se reintenta) y una llamada HTTP como backend caído (sigue el siguiente ciclo).

## Entrega al menos una vez y duplicados

El agente garantiza entrega "al menos una vez": una orden se confirma (`enviado`) solo después de imprimirse. Si el agente se reinicia o se finaliza a la fuerza justo entre imprimir y confirmar, la orden sigue PENDIENTE en el backend y se vuelve a imprimir. El duplicado se reconoce porque lleva el mismo número de comanda (`#0042`) y es aceptable: es preferible a perder una comanda. (Mientras el agente sigue vivo, una confirmación fallida solo se reintenta, no se reimprime; ese registro vive en memoria y se pierde al reiniciar.)

Un tiempo de espera puede producir un ticket duplicado si la impresora lo recibió pero tardó en responder; es aceptable y se reconoce por el mismo número de comanda. En COM, si el `open` termina después del timeout, el puerto se cierra de inmediato y no se escribe; un `write` ya iniciado no se puede cancelar. Un error espontáneo del puerto se registra en el log y no cierra el agente.

## Estructura

- `src/ticket.ts`: construye los bytes ESC/POS de una orden.
- `src/api.ts`: cliente del backend (login y re-login automático ante 401).
- `src/printers.ts`: salidas USB (Windows RAW vía PowerShell) y COM (`serialport`).
- `src/agente.ts`: ciclo de consulta, impresión, confirmación y reintentos.
- `src/index.ts`: arranque, sondeo sin solapar ciclos y apagado limpio (Ctrl+C).

> Las salidas USB y COM no se han verificado con hardware (la impresora POS58C3 aún no está instalada en Windows); se confirmarán con la impresora real. Las pruebas automáticas usan un backend y una impresora simulados.

> Riesgo conocido: con la cola RAW del spooler de Windows, `WritePrinter` puede aceptar el trabajo aunque la impresora USB esté apagada; el agente confirmaría `ENVIADO` sin que salga el ticket. Pendiente de verificar con la impresora real (ver `docs/operacion/impresion.md`: lista de verificación y solución de problemas).
>
> Login: tras un login fallido el agente espera 30 s, 60 s, 120 s... (tope 5 min) antes de reintentar, para no agotar el límite de logins por IP del backend.

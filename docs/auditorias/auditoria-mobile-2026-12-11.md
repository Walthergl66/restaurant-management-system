# Auditoría de la app móvil — 2026-12-11

Alcance: `mobile/` completo (≈16.6k líneas en `src/`), rama `resolve_bugs_interfaz`.
Método: herramientas automáticas + revisión manual de sesión, contrato con el backend,
flujos por rol (cliente, mesero, cocina/mostrador, repartidor), rendimiento y mantenimiento.
No se ejecutó la app en un dispositivo; los hallazgos salen del código y del contrato del backend.

## Resultado de herramientas

| Verificación | Resultado |
|---|---|
| `npx tsc --noEmit` | ✅ sin errores |
| `node --test` (22 archivos `*.test.mjs`) | ❌ 90/94 — fallan 4 en `features/ubicacion/cobertura.test.mjs` |
| `npx expo install --check` | ⚠️ 8 paquetes desalineados con Expo SDK 58 |
| Lint | — no hay ESLint configurado en mobile |
| CI | — los tests de mobile no corren en `.github/workflows/ci.yml` y `package.json` no tiene script `test` |

## Hallazgos

### Alta

> A1, A2 y A3 quedaron corregidos en commits posteriores a esta auditoría.

**A1. El checkout del cliente descarta los ingredientes retirados.**
`src/app/checkout.tsx:198-204` arma las líneas a mano con `productoId`, `cantidad`, `extraIds` y
`observaciones`, sin `ingredientesRemovidos`. El backend sí los acepta
(`CrearPedidoClienteRequest.ItemRequest.ingredientesRemovidos`) y el carrito los guarda y los muestra
("Sin: cebolla"). Resultado: el cliente ve "sin cebolla" en el resumen, pero la cocina recibe el
producto normal. El mesero no tiene el problema porque usa `aLineaPedido`.
*Arreglo:* `items: items.map(aLineaPedido)`.

**A2. Al abrir la app, la sesión restaurada pisa los tokens recién rotados.**
`src/features/auth/AuthContext.tsx:58-65`: si el access token guardado expiró, `getMe()` da 401,
`apiClient` refresca y guarda el par nuevo, y luego `restoreSession` vuelve a guardar
`stored.accessToken`/`stored.refreshToken` (los viejos). En el siguiente refresh se envía un refresh
token ya consumido; el backend lo trata como reutilización y **revoca toda la familia del usuario**
(`AuthService.java:216-232`). Efecto: cierre de sesión inesperado en este y en todos los demás
dispositivos del usuario. Pasa cada vez que se abre la app con el access token vencido.
*Arreglo:* guardar solo `usuario` sobre lo que haya en almacenamiento en ese momento (releer
`authStorage.load()` tras `getMe`).

**A3. Un fallo de red durante el refresh cierra la sesión.**
`src/shared/api/apiClient.ts:56-77`: cualquier excepción de `fetch` o respuesta no-OK (incluye 5xx o
gateway caído) llama a `handleSessionExpired()`. Un repartidor que pierde señal unos segundos justo
cuando expira su token queda deslogueado a mitad de recorrido.
*Arreglo:* cerrar sesión solo con 401/403 del endpoint de refresh; ante error de red o 5xx devolver
`ApiError(status 0)` y conservar la sesión.

### Media

**M1. Tokens en `AsyncStorage` sin cifrar** (`src/shared/storage/authStorage.ts`). En Android es un
archivo/SQLite legible con root o backup. Recomendado `expo-secure-store` para el refresh token.

**M2. WebSocket con token fijo.** `src/features/pedidos/estadoSocket.ts:36` pone el token en
`connectHeaders` una sola vez; con `reconnectDelay` las reconexiones posteriores a la expiración del
token fallan para siempre en silencio. Usar `beforeConnect` para leer el token vigente. Además, el
detalle del pedido (`app/pedido/[codigo].tsx`) no tiene sondeo de respaldo: si el socket no conecta,
el estado no avanza hasta salir y volver. *Pendiente de verificar en dispositivo:* stompjs en React
Native suele necesitar `forceBinaryWSFrames` y `appendMissingNULLonIncoming` para recibir mensajes.

**M3. Fuga del seguimiento GPS.** `src/features/delivery/useUbicacion.ts:66`: si la pantalla se
desmonta mientras `watchPositionAsync` aún no resuelve, la limpieza ya corrió y la suscripción
asignada después nunca se elimina (GPS activo y batería). Tras el `await`, si `!activo`, llamar
`remove()` de inmediato.

**M4. Pedido de mesa duplicable.** `ArmadoPedidoScreen.tsx:108` genera un código nuevo en cada
intento de `enviar`. Si la confirmación llega al backend pero la respuesta se pierde, la app intenta
cancelar el borrador, muestra error y el mesero reenvía con otro código: dos pedidos en cocina.
Conservar el código entre reintentos hasta un éxito (como hace el checkout del cliente).

**M5. Sin timeout en las peticiones.** `apiClient.request` no usa `AbortController`; con red mala
una petición puede quedar colgada y la pantalla en spinner indefinido.

**M6. Listas que no se refrescan solas.**
- Repartidor, "Mis entregas" (`useMisEntregas.ts`): carga solo al montar; una asignación nueva no
  aparece hasta hacer pull-to-refresh.
- Cliente, "Pedidos" (`app/(tabs)/orders.tsx`): el socket solo alimenta la alerta de llegada; los
  estados de la lista no cambian hasta refrescar a mano.
Las demás pantallas operativas (cocina, mostrador, mesas, disponibles, efectivo) sí usan `useSondeo`.

**M7. Tests desactualizados y fuera de CI.** `cobertura.test.mjs` prueba el contrato viejo
(`{ dentro, distanciaKm }`); el código y el backend usan `{ available, reason, message }`. Además el
test espera `puedeConfirmarPunto(null) === true` y hoy devuelve `false` (decisión de producto a
confirmar). Agregar `"test"` a `package.json` y un job de mobile en CI evitaría que vuelva a pasar.

**M8. Dependencias desalineadas.** `node_modules` tiene `expo@58.0.26` aunque `package.json` pide
`~58.1.1`, y `expo install --check` reporta 8 paquetes (`expo`, `expo-router`, `react-native`,
`react-native-screens`, …). Correr `npm install` y `npx expo install --fix`.

### Baja

- **Dependencias sin uso:** `react-native-maps` (y el placeholder
  `REEMPLAZAR_CON_GOOGLE_MAPS_ANDROID_API_KEY` en `app.json`) y `expo-linear-gradient`. Los mapas
  usan Leaflet en `WebView`.
- **Código muerto:** `features/pedidos/normalizarPedido.ts` (solo lo usa su test) y la ruta
  `app/product/[id].tsx` (nadie navega a ella; el cliente usa `/producto/[id]` y el mesero
  `/(waiter)/product/[id]`). El README de mobile todavía la lista.
- **Leaflet desde CDN** (`unpkg`/`jsdelivr`) sin integridad (SRI): el mapa depende de un tercero y de
  tener internet. Empaquetarlo como asset local lo resuelve.
- **Dirección duplicada en reintentos de checkout:** si `agregarDireccion` funciona y luego falla
  `crearPedido`, el reintento crea otra dirección.
- **`useSondeo` sin control de petición en curso:** con red lenta pueden solaparse cargas.
- **Historial del cliente limitado a 20 pedidos**, sin paginación.
- **Varios sockets a la vez:** la pestaña Pedidos abre un cliente STOMP por cada domicilio activo.
- **Guard de rutas por grupo:** las pantallas raíz (`checkout`, `direcciones`, `metodos-pago`) no
  redirigen a otros roles; el backend valida igual, así que es solo navegación.
- **Contenido estático:** teléfono de soporte `555 000 0000` en `app/ayuda.tsx` (placeholder) y
  `CENTRO_INICIAL` fijo en `SelectorUbicacion.tsx:35`.
- 12 usos de `any` (sobre todo `catch (err: any)`).

## Lo que está bien

- Typecheck estricto limpio; sin `console.log`; sin secretos en el repo (`.env` ignorado).
- Un único cliente HTTP con refresh atómico compartido y mapeo de ProblemDetail.
- Idempotencia correcta en checkout, confirmación de recepción y PIN de entrega.
- Navegación inicial por permisos con prioridad clara (`rutaInicial.ts`), con tests.
- Datos de negocio 100 % del backend (menú, precios, recargo, cobertura, mesas, zonas, entregas).
- Manejo de "sin conexión" explícito en las pantallas del repartidor.

## Orden sugerido de arreglo

1. A1, A2, A3 (cambios pequeños y de alto impacto).
2. M3, M4, M5, M2.
3. M7 y M8 (tests + CI + dependencias).
4. M6, M1 y la limpieza de baja prioridad.

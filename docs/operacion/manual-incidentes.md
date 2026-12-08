# Manual de incidentes: caída de una instancia del backend

Procedimiento para detectar, diagnosticar y recuperar la caída de una réplica
del backend cuando se opera con el [gateway HA](gateway-ha.md), y para verificar
el servicio de extremo a extremo antes y después. Los tiempos citados son los
medidos en el laboratorio del 7 de diciembre de 2026. No son objetivos de
servicio aprobados: RTO, RPO y alertas siguen pendientes de definir con
operaciones.

## 1. Prueba de extremo a extremo (antes y después de intervenir)

La prueba recorre la misma ruta que el navegador: web → rewrite `/api/*` →
gateway → backend sano → PostgreSQL. Envía cada petición con un
`X-Correlation-ID` propio para localizarla después en los registros.

| Paso | Petición (por el origen web) | Esperado |
|---|---|---|
| 1 | `GET /login` | 200: la web responde |
| 2 | `GET /api/health` | 200 `UP` y `instance_id` de la réplica que atendió |
| 3 | `GET /api/ready` | 200 `READY` con `checks.database=UP` |
| 4 | `POST /api/v1/auth/login` | 200 con `accessToken` |
| 5 | `GET /api/v1/auth/me` | 200 con el usuario autenticado |
| 6 | `POST /api/v1/categorias` (nombre único de prueba) | 201 |
| 7 | `GET /api/v1/categorias` | 200 e incluye la categoría creada |
| 8 | `GET /api/v1/menu` | 200 |
| 9 | `GET /api/v1/mesas` | 200 |

Registra el estado inicial antes de cualquier intervención: contenedores y su
healthcheck, `/gateway/health`, `/actuator/health` a través del gateway y
`/api/health` y `/api/ready` de cada réplica.

La categoría de prueba queda creada. En un entorno real, desactívala desde el
catálogo o usa un nombre que el equipo reconozca como prueba.

## 2. Detección

| Señal | Dónde | Significado |
|---|---|---|
| `502` o tiempo agotado en la API durante unos segundos | Clientes, monitor externo | El gateway aún no retiró la réplica caída. |
| `HTTP request failed` del chequeo activo, réplica concreta | Log de Caddy (`docker compose logs api-gateway`) | Caddy no alcanza `/actuator/health` de esa réplica. |
| `dial tcp: lookup <réplica>: ...` en un error de petición, con `X-Correlation-Id` | Log de Caddy | Petición concreta afectada; buscar el mismo cid en clientes. |
| Contenedor `exited` o `unhealthy` | `docker compose ps` | Proceso detenido o sin pasar su healthcheck. |
| `/api/health` sin respuesta en la réplica | Puerto directo de la réplica | El proceso no atiende HTTP. |

## 3. Diagnóstico

1. **¿Es una réplica o todas?** Si `/actuator/health` por el gateway responde
   200 y `instance_id` muestra la otra réplica, el servicio está degradado pero
   disponible. Si responde 503 o no responde, ninguna réplica está sana.
2. **¿Proceso o dependencia?** En la réplica afectada, `/api/health` sin
   respuesta indica que el proceso cayó. `/api/health` 200 con `/api/ready` 503
   (`database=DOWN`) indica que el problema es PostgreSQL. En ese caso no
   reinicies el backend: revisa la base, porque la otra réplica estará igual.
3. **Causa de la parada.** Revisa
   `docker compose logs --since 10m <réplica>`: «Commencing graceful shutdown»
   indica una parada ordenada (despliegue u operador). Errores de memoria o una
   salida abrupta sin esa línea indican un fallo.
4. **Peticiones afectadas.** Toma los `X-Correlation-ID` de los errores del
   gateway y búscalos en los clientes y en los logs del backend
   (`[cid=...]`).

## 4. Impacto esperado

- La web `/login` y los recursos estáticos siguen disponibles.
- Con el `Caddyfile` actual, las peticiones a la API reciben 502 o tiempo
  agotado durante unos 8 s, hasta que Caddy atiende desde el secundario. La
  [mejora propuesta](gateway-ha.md#mejora-propuesta-pendiente-de-decisión)
  elimina esa ventana en el laboratorio.
- Las sesiones no se pierden: ambas réplicas comparten `JWT_SECRET` y base.
- Una escritura que falló con 502 **no** debe reintentarse a ciegas. Comprueba
  primero si se aplicó. La confirmación de pedidos exige `Idempotency-Key`,
  así que repetirla con la misma clave no duplica; otras escrituras no tienen
  esa protección.
- Mientras solo queda una réplica no hay redundancia: una segunda caída deja
  la API sin servicio.

## 5. Recuperación

1. Arranca la réplica: `docker compose start <réplica>`, o el equivalente del
   entorno.
2. Espera a que su healthcheck pase a `healthy`. En el laboratorio, Spring
   tardó unos 15 s en arrancar y el healthcheck pasó a `healthy` 21 s después
   del arranque.
3. Comprueba que el gateway la reincorpora: el log de Caddy muestra
   `host is up` tras dos chequeos sanos (≈7 s después de que Spring responde) y, con `lb_policy first`,
   el primario vuelve a recibir el tráfico sin cortes.
4. Repite la prueba de extremo a extremo de la sección 1 y compárala con la
   inicial.

## 6. Informe de la incidencia

Registra, con horas UTC:

- **Cronología:** parada, primera señal, conmutación del gateway, arranque,
  vuelta al servicio completo.
- **Diagnóstico:** causa raíz y por qué el sistema reaccionó así.
- **Impacto:** peticiones y operaciones afectadas (por `X-Correlation-ID`),
  duración de la ventana de error y tiempo en modo degradado.
- **Recuperación:** acciones, resultado de la prueba de extremo a extremo
  posterior y acciones pendientes.

# Gateway de API con failover

El gateway Caddy ofrece una sola URL de API a frontend y mobile, y distribuye
las peticiones entre un backend primario y otro secundario. Su red debe poder
alcanzar ambos upstreams; el mecanismo funciona igual si se conectan por LAN,
Tailscale, DNS privado u otra red.

```mermaid
flowchart LR
  Clients[Frontend y mobile] --> Ingress[Ingress TLS del despliegue]
  Ingress --> Gateway[Caddy API gateway]
  Gateway -->|primario si está sano| A[Backend A]
  Gateway -->|failover| B[Backend B]
  A --> DB[(PostgreSQL compartido)]
  B --> DB
```

## Despliegue

El gateway se ejecuta por separado de los backends. Para que el fallo de una
máquina backend no apague también el punto de entrada, colócalo en una máquina
o servicio de gateway independiente y estable.

1. Copia `gateway/.env.example` como `gateway/.env`.
2. Define `BACKEND_PRIMARY_URL` y `BACKEND_SECONDARY_URL` con URLs completas
   (`http://` o `https://`, host y puerto) que sean alcanzables **desde el
   contenedor del gateway**. Se puede usar DNS privado o IP, según la red.
3. Inicia el componente desde la raíz del repositorio:

   ```bash
   docker compose --env-file gateway/.env -f gateway/compose.yml up -d
   ```

Por defecto, Docker publica Caddy en `127.0.0.1:2323`. El listener interno es
HTTP en el puerto `8080`; termina TLS en el ingress del entorno, por ejemplo
Tailscale Serve, Caddy/Traefik externo o un balanceador del proveedor. Si el
ingress no corre en el mismo host, configura `API_GATEWAY_BIND_ADDRESS` con
una interfaz privada alcanzable por ese ingress. No lo cambies a `0.0.0.0`
salvo que la red y el firewall estén preparados para exponerlo.

`/gateway/health` verifica que Caddy responde. `/actuator/health` atraviesa el
gateway hacia un backend sano y sirve para verificar la ruta API.

## Failover y límites

Caddy prefiere el upstream primario con `lb_policy first`. Consulta
`/actuator/health` cada 5 segundos, lo marca no sano tras dos fallos y lo
considera recuperado tras dos respuestas sanas. El endpoint de Spring entrega
el estado general de salud con detalles ocultos en producción; si PostgreSQL
no está disponible, ese backend no debe recibir tráfico.

Cuando un backend deja de estar sano, las peticiones nuevas se dirigen al otro.
Una petición que ya estaba procesándose puede fallar durante la caída. No se
deben reintentar automáticamente operaciones de escritura como pedidos o
cobros sin una protección de idempotencia, porque el backend pudo confirmar la
operación antes de perderse la respuesta.

El gateway no replica datos. Ambos backends deben ejecutar versiones
compatibles, apuntar a la misma base PostgreSQL y compartir exactamente
`JWT_SECRET`; los refresh tokens también se persisten en la base. PostgreSQL y
el propio gateway siguen siendo dependencias comunes y posibles puntos únicos
de fallo. Los límites del pool Hikari son por instancia: el perfil `prod`
configura hasta 20 conexiones por backend, así que revisa el presupuesto del
servidor PostgreSQL antes de ejecutar ambos a la vez.

## Comportamiento verificado ante la caída de un backend

Prueba de laboratorio del 7 de diciembre de 2026 (proyecto 4.4), con este
`Caddyfile` sin cambios, dos réplicas del commit `42dd3203`, la web
construida con `BACKEND_URL` apuntando al gateway y una PostgreSQL de
laboratorio. Se detuvo el backend primario con `docker compose stop` mientras
un monitor consultaba la API cada segundo.

| Momento | Hora UTC | Qué se observó |
|---|---|---|
| Parada del primario | 22:01:26 | Apagado ordenado de Spring en 0,04 s; la réplica deja de existir en el DNS de Docker. |
| Ventana de error | 22:01:27–22:01:33 | Una petición a la API recibe **502** tras ≈6 s (`dial tcp: lookup backend-a: i/o timeout`); el monitor registra su primer fallo a las 22:01:27. La web `/login` sigue respondiendo. |
| Conmutación | 22:01:34 | Primera respuesta 200 desde el secundario (1,6 s). El log de Caddy registra fallos del chequeo activo a las 22:01:32,1 y 22:01:35,7. |
| Servicio degradado estable | 22:01:35–22:02:23 | Todas las peticiones responden 200 desde el secundario, incluidos login y escrituras. |
| Arranque del primario | 22:02:00 → 22:02:17 | Spring arranca en 14,9 s y Flyway valida 41 migraciones sin aplicar nada. |
| Vuelta al primario | 22:02:24 | Dos chequeos sanos seguidos: `host is up` y el tráfico vuelve al primario, sin errores. |

La causa observada en el log es la resolución DNS del nombre del contenedor
detenido: agota el tiempo (`lookup backend-a: i/o timeout`) y consume los 5 s
de `lb_try_duration` antes de que Caddy pruebe el secundario. Con
`lb_policy first` el primario sigue siendo la primera opción hasta que se retira. El token emitido por
una réplica es válido en la otra, así que los usuarios conectados no pierden la
sesión.

### Mejora propuesta (pendiente de decisión)

En el mismo laboratorio se repitió la prueba añadiendo al bloque
`reverse_proxy` un chequeo pasivo y un límite de conexión:

```caddy
fail_duration 30s
max_fails 1
transport http {
	dial_timeout 1s
}
```

Con esa variante no hubo ningún 502. La peor petición tardó 1,3 s y fue
atendida por el secundario, y la prueba de extremo a extremo pasó completa
durante el fallo. El tiempo de conexión de 1 s incluye la resolución DNS. Hay
que validarlo en la red real, por ejemplo por Tailscale o en otra región, antes
de adoptarlo en `gateway/Caddyfile`.

El procedimiento de respuesta ante esta incidencia está en el
[manual de incidentes](manual-incidentes.md).

## Configurar los clientes

El frontend en ejecución nativa usa `BACKEND_URL` como origen del rewrite
`/api/*`. El frontend dentro del Compose principal conserva por defecto
`http://backend:8080`; para usar el gateway, define `FRONTEND_BACKEND_URL` con
el origen alcanzable desde el contenedor frontend, sin `/api` al final. Por
ejemplo:

```env
FRONTEND_BACKEND_URL=https://api.example.com
```

En `mobile/.env`, apunta `EXPO_PUBLIC_API_URL` al mismo origen más `/api/v1`:

```env
EXPO_PUBLIC_API_URL=https://api.example.com/api/v1
```

En producción, usa la URL HTTPS del ingress y comprueba que el teléfono y el
servidor frontend puedan alcanzar el gateway. Revisa también
`CORS_ALLOWED_ORIGINS` para el origen web real y conserva el soporte de
WebSocket si la aplicación utiliza `/ws`.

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

Por defecto, Docker publica Caddy en `127.0.0.1:8081`. El listener interno es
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

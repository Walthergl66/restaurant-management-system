# Gateway de API

Este componente publica una URL de API y enruta hacia dos backends con chequeos
HTTP activos. Configura los upstreams en `gateway/.env` a partir de
`.env.example`; ambos deben ser alcanzables desde el contenedor del gateway. Por
defecto, el puerto del host es `127.0.0.1:2323` y el puerto interno de Caddy es
`8080`.

La guía de despliegue, TLS, configuración de frontend/mobile y límites del
failover está en [`docs/operacion/gateway-ha.md`](../docs/operacion/gateway-ha.md).

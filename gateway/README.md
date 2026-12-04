# Gateway de API

Este componente publica una URL de API y enruta hacia dos backends con chequeos
HTTP activos. Configura los upstreams en `gateway/.env` a partir de
`.env.example`; ambos deben ser alcanzables desde el contenedor del gateway.

La guía de despliegue, TLS, configuración de frontend/mobile y límites del
failover está en [`docs/operacion/gateway-ha.md`](../docs/operacion/gateway-ha.md).

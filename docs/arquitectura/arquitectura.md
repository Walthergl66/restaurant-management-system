# Arquitectura del sistema

## Vista general

Monorepo con tres clientes/componentes principales: API Spring Boot modular, aplicación web Next.js y aplicación móvil Expo. La API persiste en PostgreSQL externo. La web enruta `/api/*` al backend; la app móvil usa la URL de API configurada para su entorno.

```mermaid
flowchart LR
  Web[Web Next.js] -->|HTTP /api| API[API Spring Boot]
  Mobile[App móvil Expo] -->|HTTP| API
  Web -. opcional .-> GW[Gateway Caddy]
  Mobile -. opcional .-> GW
  GW -->|primario/failover| APIA[Backend A]
  GW -->|primario/failover| APIB[Backend B]
  API -->|JDBC + Flyway| DB[(PostgreSQL externo)]
  APIA --> DB
  APIB --> DB
  API --> Mail[Brevo]
```

## Backend

El backend implementa un monolito modular con Spring Modulith. Los módulos de dominio encapsulan web, aplicación, dominio e infraestructura cuando corresponde. Los contratos HTTP se exponen mediante controladores y DTO; repositorios JPA conectan dominio/aplicación con PostgreSQL. Flyway versiona el esquema. Seguridad basada en Spring Security y JWT reside principalmente en usuarios.

## Clientes

La web utiliza Next.js App Router, módulos por feature y un cliente HTTP común; el rewrite de Next evita que el navegador necesite conocer el host interno del backend. La app móvil organiza rutas Expo y módulos compartidos/funcionales; su dirección API se resuelve según la configuración del cliente.

Web y Expo usan el mismo logo transparente aprobado de Estación Burger, empaquetado en cada cliente como `frontend/public/estacion-burger-identidad.png` y `mobile/assets/estacion-burger-identidad.png`. En web identifica el acceso y los shells autenticados; en móvil aparece en los formularios de acceso y en encabezados operativos. La configuración Expo reutiliza el archivo móvil para el icono, el icono adaptativo Android, el favicon y la pantalla de inicio. En ambos clientes cambia el arte del logo; los fondos y la composición existente del login se conservan.

Para despliegues con dos instancias API, el gateway opcional Caddy ofrece un
origen estable y conmuta entre ellas mediante health checks HTTP. Se ejecuta
independientemente de los backends; véase la [guía operativa del gateway](../operacion/gateway-ha.md).

Para demostraciones locales existe el panel de [orquestación visual](../../orquestacion/README.md).
Sirve la web de Next.js por un puerto de presentación, ofrece una entrada API
separada para Expo y permite elegir qué réplica atiende cada canal. Sus
preferencias son web → backend 1 y móvil → backend 2. Consulta Docker y las
sondas de las dos réplicas y puede detener o arrancar esos contenedores; por
eso también interrumpe cualquier tráfico que entre directamente a ellos. El
panel y estos puertos son una herramienta de desarrollo y presentación,
separada del gateway Caddy y de la topología de producción.

## Disponibilidad y comportamiento ante fallos

En el modo de dos instancias, la ruta de una petición del navegador es:
web Next.js → rewrite `/api/*` → gateway Caddy → backend sano → PostgreSQL.
Cada pieza tiene su propio control de salud:

| Control | Quién lo usa | Qué comprueba |
|---|---|---|
| Healthcheck Docker del backend (`/actuator/health`, cada 10 s) | Docker / orquestador | El proceso responde y su estado agregado, incluida la base, es `UP` |
| Chequeo activo del gateway (`/actuator/health`, cada 5 s, 2 fallos / 2 éxitos) | Caddy | Decide qué réplica recibe tráfico (`lb_policy first`: primario mientras esté sano) |
| `/api/health` | Operación, monitores | Liveness: el proceso atiende HTTP; incluye `instance_id` |
| `/api/ready` | Operación, monitores | Readiness: `SELECT 1` con límite de 2 s; 503 si la base no responde |
| Healthcheck de la imagen web (`runtime`) | Docker | La web responde en el puerto 3000 |

El `X-Correlation-ID` atraviesa la web, el gateway y el backend: el log de
errores de Caddy y cada línea del backend (`[cid=…]`) muestran el mismo valor.

| Fallo | Comportamiento | Evidencia |
|---|---|---|
| Cae una réplica del backend | El gateway la retira tras dos chequeos fallidos y usa la otra; la sesión JWT sigue siendo válida. Con la configuración actual hay una ventana de unos 8 s con respuestas 502. | [Prueba del gateway](../operacion/gateway-ha.md#comportamiento-verificado-ante-la-caída-de-un-backend) |
| Vuelve la réplica | Tras dos chequeos sanos el gateway la reincorpora (primario de nuevo) sin cortes. | Ídem |
| PostgreSQL no responde | `/api/ready` y `/actuator/health` dejan de estar sanos en **todas** las réplicas, así que el gateway no tiene a dónde conmutar; `/api/health` sigue en 200. | [ODDD: sondas](../operacion/oddd.md#sondas-y-correlación) (sondas verificadas por réplica; la caída de la base no se repitió con el gateway) |
| Cae el gateway | No hay conmutación: es un punto único de fallo, igual que PostgreSQL. | [Gateway HA](../operacion/gateway-ha.md#failover-y-límites) |

Con dos réplicas activas siguen pendientes los mecanismos que describe la
[decisión de escalado](decisiones/escalado.md): el límite de intentos de login
es local a cada proceso y el outbox no coordina el procesamiento entre
instancias. La respuesta ante incidencias está en el
[manual de incidentes](../operacion/manual-incidentes.md).

## Despliegue

Docker Compose ejecuta backend y web. PostgreSQL es un servicio externo y debe estar disponible antes de que arranque la API. La API aplica migraciones al inicio. Producción y variables sensibles se configuran según [produccion.md](../operacion/despliegue.md).

## Límites conocidos

La topología real de producción, proveedor cloud, terminación TLS, dominios, escalado horizontal y alta disponibilidad dependen del entorno y deben confirmarse con su operador.

## Control de versiones

| Versión | Fecha | Cambio |
|---|---|---|
| 1.0 | — | Vista general, backend, clientes, despliegue y límites (versión previa sin control explícito). |
| 1.1 | 2026-12-07 | Añade «Disponibilidad y comportamiento ante fallos»: controles de salud, correlación y modos de fallo verificados en la prueba de caída de una réplica (proyecto 4.4). |

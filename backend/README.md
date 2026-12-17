# Backend — Sistema de Gestión de Pedidos de Restaurante

API REST del backend de un sistema integral para la gestión operativa y
administrativa de un restaurante: productos, mesas, pedidos, comandas por
área, impresión (patrón outbox), usuarios con permisos por rol, cuenta, anulaciones, cobro, facturación, caja,
reportes y delivery.

Las comandas se imprimen con el agente local `print-agent/`, que consulta la cola de impresión de este backend con una cuenta de rol `IMPRESION` (ver [docs/operacion/impresion.md](../docs/operacion/impresion.md)).

## Stack

- **Java 25 (LTS)** + **Spring Boot 4.1.x**
- **Spring Modulith 2.x**: monolito modular, fronteras verificadas en pruebas
- **PostgreSQL 16** + **Flyway** (migraciones versionadas)
- **Spring Security + JWT** (HS256, permisos por rol y método)
- **springdoc-openapi** (Swagger UI `/swagger-ui.html`)
- Errores con **ProblemDetail (RFC 7807)**
- **JUnit 5 + Testcontainers** (pruebas contra PostgreSQL real)
- Dinero siempre con **`BigDecimal`** (`Money`, redondeo definido en un solo lugar)

## Módulos (Spring Modulith)

Cada módulo vive en `com.restaurante.<modulo>` con los sub-paquetes
`domain`, `application`, `web` e `infrastructure`:

`usuarios`, `catalogo`, `mesas` (con zonas), `pedidos`, `comandas`, `configuracion`,
`anulaciones`, `cuentas`, `pagos`, `facturacion`, `caja`, `finanzas`, `reportes`, `ventas`,
`auditoria`, `clientes`, `delivery`, `archivos` y `shared` (base de dominio).

## Requisitos

- JDK 25 (Temurin) con `JAVA_HOME` apuntando a él
- Docker (ejecución del backend y pruebas con Testcontainers); una instancia
  PostgreSQL externa accesible

## Puesta en marcha (local)

Tienes dos alternativas para ejecutar el backend:

### Opción 1: Con Docker Compose

Desde la raíz del repositorio:

```bash
docker compose --env-file backend/.env --env-file frontend/.env up --build -d
```

Compose inicia backend y web. Configura `DB_HOST`, `DB_PORT`, `DB_NAME`,
`DB_USER`, `DB_PASSWORD` y `DB_SSLMODE` en `backend/.env`. La base debe existir y ser
accesible desde Docker. Flyway aplica las migraciones al iniciar, por lo que el
usuario necesita permisos para crear y modificar los objetos del esquema. Si
la BD está en el mismo equipo que Docker, usa `DB_HOST=host.docker.internal`;
para un host remoto, usa su DNS o IP. TLS es obligatorio por defecto
(`DB_SSLMODE=require`); usa `disable` solo si el servidor no admite TLS.

### Opción 2: De forma nativa con Maven

Desde WSL o Linux, ejecuta el wrapper dentro de `backend/`:

```bash
cd backend
./mvnw spring-boot:run
```

El archivo `backend/mvnw` se conserva con finales LF para que su shebang
`#!/bin/sh` funcione desde WSL. En Windows nativo se usa `mvnw.cmd`.

Para empaquetar y ejecutar el JAR manualmente:

```bash
./mvnw -q clean package -DskipTests
java -jar target/*.jar
```

La aplicación queda en `http://localhost:8080` (health real:
`/actuator/health`). En desarrollo se probó en otros puertos con
`--server.port=8081`.

### Configuración por variables de entorno

La aplicación arma la URL JDBC con `DB_HOST`, `DB_PORT` y `DB_NAME`, y lee el
archivo `.env` **por sí sola**: `spring.config.import` busca `./.env` y
`./backend/.env`, así que funciona arrancando desde `backend/` o desde la raíz.
El archivo pertenece al backend y se comparte con las utilidades de base de datos.
Spring Boot carga esta configuración desde `backend/.env` al ejecutar desde `backend/`.

Ojo con el perfil: `SPRING_PROFILES_ACTIVE` **no activa el perfil si está dentro
de `.env`** (verificado: el perfil se decide antes de procesar los archivos
importados). Debe llegar como variable real del entorno o como propiedad de
sistema:

```bash
SPRING_PROFILES_ACTIVE=dev ./mvnw spring-boot:run    # dentro de backend/
```

Sin perfil la app arranca, pero con la configuración **fail-closed**: sin
Swagger, sin `/actuator/metrics`, sin CORS y con `/actuator/health` sin
detalles. Eso es intencionado, no un error de arranque.

El archivo `.env` local está ignorado por Git. No subas credenciales al
repositorio. Genera el secreto del JWT con `openssl rand -hex 64` y ponlo en
`JWT_SECRET`: no hay valor por defecto en ningún perfil, sin el secreto la
aplicación se niega a arrancar en vez de firmar tokens con una clave conocida.

Perfiles: no hay perfil por defecto (a propósito). `dev` es el único que abre
Swagger, métricas y CORS con comodín; `prod` exige `JWT_SECRET`,
`ADMIN_INITIAL_PASSWORD`, `CORS_ALLOWED_ORIGINS` (sin `*`) y las credenciales de
base de datos.

| Variable | Default | Descripción |
| --- | --- | --- |
| `DB_HOST` | `localhost` | Host PostgreSQL (en Docker, configura el host externo; si corre en el equipo local, `host.docker.internal`) |
| `DB_PORT` | `5432` | Puerto PostgreSQL |
| `DB_NAME` | `restaurante` | Base de datos |
| `DB_USER` | `restaurante` | Usuario de BD |
| `DB_PASSWORD` | *(obligatoria en el entorno)* | Contraseña de BD |
| `DB_SSLMODE` | `require` | Modo TLS de PostgreSQL; `disable` para servidores sin TLS |
| Pool Hikari (perfil base) | 3 conexiones máximo, 1 ociosa | Reduce el consumo al ejecutar una instancia local contra una BD compartida; `prod` usa 20/5. |
| `SERVER_PORT` | `8080` | Puerto HTTP |
| `JWT_SECRET` | *(obligatorio en todos los perfiles)* | Secreto de firma HS512, mínimo 32 chars (64+ recomendado). Sin él la app no arranca. |
| `JWT_EXPIRATION_MS` | `3600000` | Expiración del access token (1 hora) |
| `JWT_REFRESH_EXPIRATION_MS` | `604800000` | Expiración del refresh token |
| `IVA_RATE` | `0.15` | Tasa de IVA (15 %, incluido en precios) |
| `ADMIN_INITIAL_PASSWORD` | `admin123` *(solo dev/test)* | Password inicial del usuario `admin`; obligatoria en prod |
| `ADMIN_INITIAL_EMAIL` | `admin` *(solo dev)* | Correo usado como nombre de acceso del administrador inicial; obligatorio en prod |
| `BREVO_HABILITADO` | `false` | Enciende el envío real por Brevo. Con `false` el correo se escribe en el log (dev/test). |
| `BREVO_API_KEY` | *(obligatoria con Brevo activo)* | Clave de la API transaccional de Brevo |
| `BREVO_REMITENTE_EMAIL` | *(obligatoria con Brevo activo)* | Remitente verificado en la cuenta de Brevo |
| `BREVO_REMITENTE_NOMBRE` | `Estación Burger` | Nombre visible del remitente |
| `BREVO_TIMEOUT` | `5s` | Timeout de conexión y de la petición |
| `SPRING_PROFILES_ACTIVE` | *(sin default)* | Perfil activo (`dev` o `prod`). La app no fija perfil por defecto: sin esta variable arranca con la configuración base. |

### Carga multimedia del catálogo

`POST /api/v1/productos/{id}/imagen` recibe `multipart/form-data` en el campo
`archivo` y admite imágenes o videos de hasta 50 MB. Requiere el permiso
`catalogo:gestionar`. El backend sube el archivo al servidor de archivos propio
(VM con nginx + WebDAV, alcanzable por Tailscale) con `PUT` y Basic Auth en
`APP_MEDIA_UPLOAD_URL/productos/<uuid>-<nombre>` y guarda la URL pública en
`producto.imagenUrl`. Los espacios y caracteres especiales del
nombre original se codifican en la URL pública; las separaciones de ruta del
nombre enviado por el cliente no crean subdirectorios. Al reemplazar la imagen
de un producto, el archivo anterior se elimina (`DELETE`) una vez confirmado el
guardado, pero solo si su URL empieza por `APP_MEDIA_PUBLIC_URL`: las imágenes
de otros orígenes (VM anterior, R2, URLs externas) no se tocan. Desactivar un producto no borra su archivo.

Configura estas variables solo en `backend/.env`:

| Variable | Uso |
| --- | --- |
| `APP_MEDIA_UPLOAD_URL` | Ruta WebDAV que recibe `PUT`/`DELETE` (`http://<IP_TAILSCALE_VM>/upload`) |
| `APP_MEDIA_PUBLIC_URL` | Ruta pública de lectura (`http://<IP_TAILSCALE_VM>/media`); es la base de las URLs guardadas |
| `APP_MEDIA_USUARIO` | Usuario de Basic Auth del WebDAV |
| `APP_MEDIA_CLAVE` | Clave de Basic Auth del WebDAV |
| `ARCHIVOS_LECTURA_URL` | Base pública de lectura del endpoint histórico `/api/v1/archivos/{id}/contenido` |

Las peticiones tienen timeout de conexión de 10 s y de lectura de 120 s. Sin
`APP_MEDIA_UPLOAD_URL` y `APP_MEDIA_PUBLIC_URL` el backend arranca igual, pero
subir un archivo responde 422 «El almacenamiento de archivos no está
configurado». El backend y los clientes que muestran las imágenes deben estar
en la red Tailscale de la VM (ver [ODDD](../docs/operacion/oddd.md)). Las
variables `R2_*` ya no se usan.

El endpoint histórico `GET/HEAD /api/v1/archivos/{id}/contenido` sigue
resolviendo imágenes vinculadas por la tabla `archivos.archivos`. El backend redirige
solo archivos con estado `VINCULADO` al servidor público anterior (la VM). La carga
nueva acepta hasta 50 MB por archivo.

### Correo transaccional (Brevo)

La verificación de correo y la recuperación de contraseña envían el código por
la API de Brevo (`POST /v3/smtp/email`). El contenido sale de las plantillas
versionadas en `src/main/resources/correo/` (`verificacion|recuperacion`
`.html` y `.txt`), no de plantillas del panel de Brevo. El backend usa HTTPS con
la API transaccional; no abre una conexión SMTP al relay.

El código de recuperación tiene 6 dígitos numéricos, vence en 30 minutos y se
puede usar una sola vez. Solicitar otro invalida los códigos anteriores de esa
cuenta. El hash se calcula como HMAC-SHA-256 con el secreto JWT compartido por
las instancias. Las solicitudes y los intentos de restablecimiento tienen un
límite de 5 por minuto por IP, incluido el reenvío del código de verificación.
La recuperación por correo aplica solo a cuentas activas `CLIENTE` y `DELIVERY`;
otros roles deben contactar al administrador. `POST /api/v1/auth/solicitar-recuperacion`
recibe `{email}` (correo válido obligatorio) y responde 200 con `usuarioEncontrado`:
`false` solo si no hay una cuenta para ese correo y `true` cuando existe, aunque esté inactiva, no pueda
recuperarse por correo o el límite impida enviar. Esto permite reconocer si el
correo está registrado; no indica si se mandó un correo. La API rechaza códigos si
la cuenta deja de ser elegible.

Los envíos de códigos de verificación y recuperación tienen un límite adicional,
persistido e independiente por cuenta y tipo: se cuenta el envío inicial, se
espera un minuto entre solicitudes y al tercer envío se suspenden nuevos envíos
durante 15 minutos. Quince minutos sin nuevos envíos reinician el contador.
La respuesta `usuarioEncontrado` sigue indicando si la cuenta existe aunque una
suspensión impida enviar; la suspensión no impide comprobar un código vigente.
El estado reside en la fila del usuario y las solicitudes por cuenta se
serializan con bloqueo de fila, por lo que se comparte entre instancias.

La app puede comprobar primero `POST /api/v1/auth/verificar-recuperacion`
con `{username, token}`. Responde 204 únicamente si el código está vigente y
corresponde a esa cuenta; esta comprobación no lo consume. El restablecimiento
posterior vuelve a validar el código y lo consume al cambiar la contraseña.
La verificación también está limitada a 5 solicitudes por minuto y por IP.

- En desarrollo y pruebas `BREVO_HABILITADO=false`: el código se registra en el
  log del backend para entrega manual (`EmisorCorreoLog`).
- En `prod` el perfil fuerza `habilitado=true` y la app **no arranca** si falta
  `BREVO_API_KEY` o `BREVO_REMITENTE_EMAIL`.
- El envío ocurre **después** de confirmar la transacción: si el registro se
  revierte no sale correo, y si Brevo falla la cuenta ya está creada (se
  registra el fallo sin código ni token). El intento se cuenta aunque el
  proveedor falle; se puede volver a solicitar sujeto a la espera y al límite.
- Brevo responde `400` si el remitente no está verificado en la cuenta.

### Usuario inicial

En desarrollo y tests el usuario `admin` usa la contraseña `admin123`.
En producción no se crea a menos que exista la variable
`ADMIN_INITIAL_PASSWORD`.

## Pruebas

```bash
cd backend
./mvnw test          # requiere Docker (Testcontainers + PostgreSQL real)
./mvnw test -Dtest=ComandaTest   # un test concreto (unit, sin Docker)
```

Las pruebas de API que heredan de `AbstractIntegracionApi` comparten la base de
Testcontainers: cada prueba prepara ubicación del restaurante y cobertura
domiciliaria amplia (`RADIO`, 500 km), y al terminar intenta cerrar la caja que
haya quedado abierta. `DeliveryCoberturaIntegrationTest` deja también esa
cobertura amplia al finalizar para no afectar otros flujos de domicilio.
Los fixtures que creen pedidos `DOMICILIO` deben enviar coordenadas válidas
dentro de esa cobertura. Si una prueba abre la caja con un `montoInicial`
distinto del fondo sugerido, debe incluir `ajusteMotivo` en la petición de
apertura, como exige la API.

## API

- Base URL: `/api/v1`
- Autenticación: `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`
- Docs interactivas: `/swagger-ui.html`
- Menú público (QR, sin autenticación): `GET /api/v1/menu`
- Vista previa de ruta vial del checkout cliente: `POST /api/v1/clientes/entrega/ruta` (`clientes:carrito-gestionar`); OpenRouteService se invoca solo desde backend.

## Docker

Imagen multi-stage (build con Maven Wrapper en `eclipse-temurin:25-jdk` y runtime en `eclipse-temurin:25-jre`, usuario no root `uid 1001`). El [`Dockerfile`](Dockerfile) documenta la imagen base de cada etapa, la instalación de dependencias, el puerto, las variables y el comando de arranque (`java -jar /app/app.jar`).

- **Puerto:** la aplicación escucha en `SERVER_PORT` (8080); se publica con `-p <puerto-host>:8080`.
- **Variables obligatorias:** `DB_PASSWORD` y `JWT_SECRET` (mínimo 32 caracteres). En `prod` también `ADMIN_INITIAL_EMAIL`, `ADMIN_INITIAL_PASSWORD` y `CORS_ALLOWED_ORIGINS`. Lista completa en `.env.example`.
- **Conexión a la base:** `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_SSLMODE` (`disable` si PostgreSQL no usa TLS, por ejemplo un contenedor local).
- **Identificación de réplica:** `INSTANCE_ID` aparece en las respuestas de `/api/health` y `/api/ready`; por defecto es el nombre de host del contenedor.

Construir y ejecutar una instancia:

```bash
docker build -t restaurante-backend:4.1 backend
docker run -d --name backend-1 -p 8081:8080   -e SPRING_PROFILES_ACTIVE=dev   -e DB_HOST=host.docker.internal -e DB_PORT=5432   -e DB_NAME=restaurante -e DB_USER=restaurante -e DB_SSLMODE=disable   -e DB_PASSWORD="$DB_PASSWORD"   -e JWT_SECRET="<minimo-32-caracteres>"   restaurante-backend:4.1
```

Dos instancias de la misma imagen contra la misma base: cambian solo el nombre, el puerto publicado y `INSTANCE_ID`. Arranca la segunda cuando la primera esté `healthy`, porque ambas ejecutan Flyway sobre la misma base.

```bash
docker run -d --name backend-2 -p 8082:8080 -e INSTANCE_ID=backend-2 <mismas variables> restaurante-backend:4.1
for p in 8081 8082; do curl -s http://127.0.0.1:$p/api/ready; echo; done
# {"status":"READY","instance_id":"backend-1","checks":{"database":"UP"}}
# {"status":"READY","instance_id":"backend-2","checks":{"database":"UP"}}
```

Un token emitido por una instancia es válido en la otra, porque comparten `JWT_SECRET` y base de datos. Los scripts de la práctica 4.1 (construcción, ejecución de dos instancias y prueba del mismo endpoint) y sus respuestas están en el informe del equipo.

## Despliegue producción (Fase 8)

```bash
# Requiere JWT_SECRET ≥32 chars y ADMIN_INITIAL_PASSWORD en prod
export JWT_SECRET="cambia-esto-por-un-secreto-512-bits-min-32"
export ADMIN_INITIAL_PASSWORD="cambia-admin-prod"
export DB_HOST="192.168.1.230"
export DB_PORT="5432"
export DB_NAME="manage_restauran"
export DB_USER="elpajarowtf"
export DB_PASSWORD="cambia-db-prod"
docker compose --env-file .env -f ../docker-compose.prod.yml up --build -d
curl http://localhost:8080/actuator/health  # {"status":"UP"}
curl http://localhost:8080/api/ready        # 200 READY o 503 si PostgreSQL no responde
curl http://localhost:8080/v3/api-docs | jq .info.title
open http://localhost:8080/swagger-ui.html
```

`docker-compose.prod.yml` levanta la app (build `backend/Dockerfile` multi-stage JDK25→JRE, usuario no root, healthcheck `/actuator/health`, Flyway migrate al arrancar, `SPRING_PROFILES_ACTIVE=prod`) y conecta a PostgreSQL externo configurado por `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` y `DB_PASSWORD`.

`application-prod.yml` arma la URL JDBC desde las variables de conexión y usa `JWT_SECRET`/`ADMIN_INITIAL_PASSWORD` vía entorno, pool Hikari 20/5, `validate` y `health.probes.enabled`.

## Respaldos (RNF-05)

Pendiente de definir: el repositorio ya no incluye scripts de respaldo ni restauración (la carpeta `database/` se eliminó por decisión del equipo). Quien administra la BD compartida realiza los respaldos; antes de aplicar migraciones en una base con datos, solicítalo.

## Pruebas de carga (RNF-04/RNF-17)

`CargaConcurrenteTest` — 50 hilos `POST /clientes/pedidos/{codigo}/confirmar` con misma `Idempotency-Key`, verifica 0 duplicadas, `@Version` y `UNIQUE(cliente_id,idempotency_key)`:

```bash
./backend/mvnw -f backend/pom.xml test -Dtest=CargaConcurrenteTest
```

Ver `docs/operacion/pruebas-carga.md` y `docs/api/README.md`. Rate limit de login, refresh, reenvío de verificación y recuperación `5/min` por IP (429 `urn:problem:restaurante:rate-limit`, deshabilitado en `test`).

## CI

GitHub Actions (`../.github/workflows/ci.yml`) ejecuta en paralelo dos trabajos
del backend y otro del frontend. `clean package -Pfast-tests` compila y corre
las pruebas rápidas; `test -Pintegration-tests` corre las pruebas marcadas
`integration`, que usan PostgreSQL con Testcontainers. Las clases que heredan
de `AbstractIntegrationTest` reciben esa etiqueta. En local, `./mvnw test`
continúa ejecutando ambas suites juntas.

Antes de compilar, cada trabajo del backend prepara Maven Wrapper con hasta tres
intentos para tolerar fallos transitorios al descargar Maven desde Maven
Central; espera 5 y 10 segundos entre intentos. Si `wget` está disponible pero
falla la descarga, el wrapper intenta también con `curl` antes de fallar. Una
vez instalado, cada trabajo reutiliza la distribución en su runner.

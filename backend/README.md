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
`anulaciones`, `cuentas`, `pagos`, `facturacion`, `caja`, `finanzas`, `reportes`,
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

Para desarrollo con PostgreSQL en Docker y el backend ejecutado con Maven,
usa `database/run-backend-dev.ps1` desde la raíz. Lee `database/.env.dev`,
sobrescribe la conexión solo durante ese proceso y conserva `backend/.env`
para la VM. Véase [database/README.md](../database/README.md).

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
`catalogo:gestionar`. El backend carga el archivo al servidor WebDAV y guarda la
URL pública en `producto.imagenUrl`. Los espacios y caracteres especiales del
nombre original se codifican en las rutas de carga y lectura; las separaciones
de ruta del nombre enviado por el cliente no crean subdirectorios.

Configura estas variables solo en `backend/.env`:

| Variable | Uso |
| --- | --- |
| `APP_MEDIA_UPLOAD_URL` | URL WebDAV de escritura |
| `APP_MEDIA_PUBLIC_URL` | Base de la URL pública del archivo |
| `APP_MEDIA_USUARIO` | Usuario Basic Auth del servidor WebDAV |
| `APP_MEDIA_CLAVE` | Clave Basic Auth del servidor WebDAV |
| `ARCHIVOS_LECTURA_URL` | Base pública de lectura para imágenes guardadas por el SFTP anterior |

El endpoint histórico `GET/HEAD /api/v1/archivos/{id}/contenido` sigue
resolviendo imágenes vinculadas antes del cambio a WebDAV. El backend redirige
solo archivos con estado `VINCULADO` al servidor público anterior. La carga
nueva acepta hasta 50 MB por archivo.

### Correo transaccional (Brevo)

La verificación de correo y la recuperación de contraseña envían el código por
la API de Brevo (`POST /v3/smtp/email`). El contenido sale de las plantillas
versionadas en `src/main/resources/correo/` (`verificacion|recuperacion`
`.html` y `.txt`), no de plantillas del panel de Brevo.

El código de recuperación tiene 8 dígitos numéricos, vence en 30 minutos y se
puede usar una sola vez. Solicitar otro invalida los códigos anteriores de esa
cuenta. El hash se calcula como HMAC-SHA-256 con el secreto JWT compartido por
las instancias. Las solicitudes y los intentos de restablecimiento tienen un
límite de 5 por minuto por IP.

- En desarrollo y pruebas `BREVO_HABILITADO=false`: el código se registra en el
  log del backend para entrega manual (`EmisorCorreoLog`).
- En `prod` el perfil fuerza `habilitado=true` y la app **no arranca** si falta
  `BREVO_API_KEY` o `BREVO_REMITENTE_EMAIL`.
- El envío ocurre **después** de confirmar la transacción: si el registro se
  revierte no sale correo, y si Brevo falla la cuenta ya está creada (se
  registra el fallo sin código ni token) y el usuario puede pedir el reenvío.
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

## API

- Base URL: `/api/v1`
- Autenticación: `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`
- Docs interactivas: `/swagger-ui.html`
- Menú público (QR, sin autenticación): `GET /api/v1/menu`
- Vista previa de ruta vial del checkout cliente: `POST /api/v1/clientes/entrega/ruta` (`clientes:carrito-gestionar`); OpenRouteService se invoca solo desde backend.

## Docker

Imagen multi-stage (build con Maven Wrapper + runtime temurin JRE):

```bash
cd backend
docker build -t restaurant-backend .
docker run --rm -p 8080:8080 \
  -e DB_HOST=host.docker.internal \
  -e DB_PORT=5432 \
  -e DB_NAME=restaurante \
  -e DB_USER=restaurante \
  -e DB_PASSWORD="$DB_PASSWORD" \
  -e JWT_SECRET="<secreto-512-bits>" \
  restaurant-backend
```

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
curl http://localhost:8080/v3/api-docs | jq .info.title
open http://localhost:8080/swagger-ui.html
```

`docker-compose.prod.yml` levanta la app (build `backend/Dockerfile` multi-stage JDK25→JRE, usuario no root, healthcheck `/actuator/health`, Flyway migrate al arrancar, `SPRING_PROFILES_ACTIVE=prod`) y conecta a PostgreSQL externo configurado por `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` y `DB_PASSWORD`.

`application-prod.yml` arma la URL JDBC desde las variables de conexión y usa `JWT_SECRET`/`ADMIN_INITIAL_PASSWORD` vía entorno, pool Hikari 20/5, `validate` y `health.probes.enabled`.

## Respaldos (RNF-05)

```bash
./database/backup.sh                          # ./database/backups/restaurante_YYYYMMDD_HHMMSS.dump
./database/backup.sh /tmp/manual.dump
./database/restore.sh ./database/backups/restaurante_20260922_120000.dump  # DROP+CREATE+pg_restore --if-exists
```

El backup usa `pg_dump -F c` (custom) contra el servidor PostgreSQL configurado; requiere `pg_dump` en el host o un cliente PostgreSQL disponible. Validación con `pg_restore --list`.

## Pruebas de carga (RNF-04/RNF-17)

`CargaConcurrenteTest` — 50 hilos `POST /clientes/pedidos/{codigo}/confirmar` con misma `Idempotency-Key`, verifica 0 duplicadas, `@Version` y `UNIQUE(cliente_id,idempotency_key)`:

```bash
./backend/mvnw -f backend/pom.xml test -Dtest=CargaConcurrenteTest
```

Ver `docs/operacion/pruebas-carga.md` y `docs/api/README.md`. Rate limit de login, refresh y recuperación `5/min` por IP (429 `urn:problem:restaurante:rate-limit`, deshabilitado en `test`).

## CI

GitHub Actions (`../.github/workflows/ci.yml`) compila y ejecuta toda la
suite (build → test con Testcontainers) desde esta carpeta.

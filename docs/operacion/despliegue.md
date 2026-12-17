# Configuración de producción

## Despliegue actual: Render + Vercel

El entorno activo usa estos servicios:

| Componente | Servicio | Región / plan | URL |
|---|---|---|---|
| API Spring Boot | Render `restaurant-management-api` | Virginia / Free | https://restaurant-management-api-n0z4.onrender.com |
| PostgreSQL 16 | Render `restaurant-management-system-db` | Virginia / Free | Conexión interna de Render |
| Web Next.js | Vercel `restaurant-management-system` | Hobby | https://estacion-burger.food |

Los servicios se enlazan desde la rama `main` del repositorio. Render construye
el Dockerfile `backend/Dockerfile` con contexto `backend` y ejecuta el perfil
`prod`; `PORT` y `SERVER_PORT` están configurados en `8080`. La API usa el
hostname interno de Postgres, por lo que el backend debe permanecer en Virginia
y en el mismo workspace. Las migraciones Flyway corren al iniciar el backend.
El despliegue inicial aplicó hasta la migración v38.

Vercel construye el frontend desde `frontend/`. La variable `BACKEND_URL` está
definida para Production y Preview con el origen de la API Render; `next.config.ts`
la usa para reescribir `/api/*` hacia el backend. En Render,
`CORS_ALLOWED_ORIGINS` incluye los dominios configurados en Vercel,
`https://estacion-burger.food`, `https://www.estacion-burger.food` y
`http://localhost:3000` para desarrollo local. Al cambiar los dominios del
frontend, actualiza este valor en el servicio Render y despliega de nuevo.

Cuando una versión web nueva consuma el monitor administrativo de pedidos de la
app (`/api/v1/clientes/operacion/monitor-pedidos`), despliega primero el backend
en Render y espera a que la API esté disponible; después despliega el frontend
en Vercel. El monitor `/pedidos` y el dashboard consultan ese endpoint, por lo
que publicar primero la web contra una API anterior dejaría esas consultas sin
la ruta requerida.

El backend desplegado en Render no puede acceder a la impresora USB conectada
al punto de venta. `print-agent` debe ejecutarse como proceso local en el PC
Windows que tiene instalada la cola de impresora. La clave configurada en
`AGENTE_IMPRESION_CLAVE` en Render debe coincidir con `AGENTE_CLAVE` del
`.env` local del agente; no se deben guardar ni publicar sus valores en el repo.
La conexión del backend ya está configurada, pero el arranque del agente en el
PC del punto de venta sigue pendiente.

### Dominio personalizado y DNS

Vercel tiene agregados y verificados `estacion-burger.food` y
`www.estacion-burger.food`; `www` redirige con HTTP 308 al dominio apex. El DNS
continúa administrado por Cloudflare. Para que Vercel pueda validar y servir
ambos dominios, queda pendiente cambiar allí sus registros:

| Tipo | Nombre | Destino | Proxy Cloudflare |
|---|---|---|---|
| A | `@` | `216.198.79.1` | Desactivado (DNS only) |
| A | `@` | `64.29.17.1` | Desactivado (DNS only) |
| CNAME | `www` | `2537f969e42c8732.vercel-dns-017.com.` | Desactivado (DNS only) |

Conserva los registros MX y TXT existentes. Hasta actualizar estos registros,
la configuración DNS permanece pendiente aunque Vercel ya muestre los dominios
verificados; el estado actual aparece como mal configurado porque Cloudflare
responde con direcciones proxyadas (`172.67.183.130` y `104.21.64.112`).

Los secretos de producción se administran en las variables de entorno de Render;
no deben copiarse a este documento ni al repositorio. El proyecto Vercel publica
la interfaz de inicio de sesión de la aplicación; la autenticación de negocio
sigue a cargo del backend.

La base está en el plan Free y Render indica vencimiento el 3 de enero de 2027.
Este plan no ofrece respaldos automáticos; exporta la base antes de esa fecha y
antes de cualquier operación que pueda perder datos.

### App móvil (APK con EAS Build)

La app Expo se compila en la nube con EAS Build, en el proyecto
`@walthergl23/estacion-burger` (`extra.eas.projectId` en `mobile/app.json`).
`mobile/eas.json` define dos perfiles:

| Perfil | Salida | Uso |
|---|---|---|
| `preview` | APK, distribución interna | Instalación directa en teléfonos |
| `production` | AAB | Publicación en Play Store (pendiente de definir) |

Ambos perfiles fijan `EXPO_PUBLIC_API_URL` a la API de Render. El token público
de Mapbox no viaja en el repositorio: es la variable `EXPO_PUBLIC_MAPBOX_TOKEN`
de EAS (entornos `preview` y `production`), porque EAS no sube `mobile/.env`.
El keystore de firma lo genera y custodia EAS (credenciales remotas).

```bash
cd mobile
npx eas-cli@latest login          # una vez, con la cuenta propietaria
npx eas-cli@latest build -p android --profile preview
```

Al terminar, EAS muestra la URL de descarga del APK y del build en expo.dev.
El `.easignore` de la raíz limita lo que se sube a `mobile/` (unos 20 MB);
sin él EAS copia el monorepo completo, incluidas las cachés del frontend. EAS
no aplica `.gitignore` cuando existe `.easignore`, y no admite una lista
blanca con negaciones (`/*` + `!/mobile/`): sube un proyecto vacío. Comprueba
el contenido con
`npx eas-cli build:inspect -p android --profile preview --stage archive --output <dir>`.
Como el backend Render usa el plan Free, puede tardar en responder la primera
petición tras un periodo inactivo.

Los builds release activan R8 (`android.enableMinifyInReleaseBuilds`). Como
`react-native-maps` incluye WorkManager y `async-storage` fija una versión de
Room más reciente, `mobile/app.json` añade mediante `expo-build-properties`
reglas que conservan los constructores de las bases Room
(`WorkDatabase_Impl`); sin ellas la app se cierra al abrir con
`Failed to create an instance of class androidx.work.impl.WorkDatabase`.

La compilación local (`npx expo prebuild` + Gradle) en Windows exige activar
`LongPathsEnabled` y usar CMake con ninja ≥ 1.12: las rutas del código nativo
generado superan los 260 caracteres.

Este documento describe las variables de entorno que el backend exige en el
perfil `prod` y cómo suministrar los secretos de forma segura. La aplicación
se niega a arrancar si faltan las obligatorias (placeholders sin default en
`application-prod.yml` + `ProdSecretsValidator`).

## Variables obligatorias

| Variable | Uso |
|---|---|
| `JWT_SECRET` | Secreto de firma HS256. Mínimo 32 caracteres (64+ recomendado). |
| `ADMIN_INITIAL_PASSWORD` | Contraseña del primer usuario `admin`. Solo se consume si no existe ningún ADMIN; si falta, no se crea. |
| `ADMIN_INITIAL_EMAIL` | Correo y nombre de acceso del primer usuario ADMIN; obligatorio en `prod`, máximo 50 caracteres. Solo se consume si aún no existe ADMIN. |
| `DB_USER` | Usuario de PostgreSQL. |
| `DB_PASSWORD` | Contraseña de PostgreSQL. |
| `CORS_ALLOWED_ORIGINS` | Lista separada por comas de orígenes permitidos para navegador, p.ej. `https://app.midominio.com,https://admin.midominio.com`. No usar `*` ni localhost en producción. |
| `BREVO_API_KEY` | Clave de la API transaccional de Brevo (envío de códigos de verificación y recuperación de contraseña). |
| `BREVO_REMITENTE_EMAIL` | Remitente verificado en la cuenta de Brevo; si no está verificado la API responde 400 y el correo no sale. |

## Opcionales (tienen default razonable)

| Variable | Default | Nota |
|---|---|---|
| `DB_HOST` | `localhost` | Suele apuntar al nombre del servicio del proxy/compose. |
| `DB_PORT` | `5432` | |
| `DB_NAME` | — | Sin default: defínala igual que el POSTGRES_DB creado. |
| `JWT_EXPIRATION_MS` | `3600000` | Access token: 1 hora. |
| `JWT_REFRESH_EXPIRATION_MS` | `604800000` | Refresh token: 7 días. |
| `BREVO_REMITENTE_NOMBRE` | `Estación Burger` | Nombre visible del remitente y de la marca en el correo. |
| `BREVO_TIMEOUT` | `5s` | Timeout de conexión y de la petición a Brevo. |
| `APP_ZONA_HORARIA` | `America/Guayaquil` | Zona horaria IANA del negocio; define el corte de día en reportes y ventas diarias. Las migraciones V42/V43 usan `America/Guayaquil` fija. |

## Cómo suministrar los secretos

Nunca se commitean valores de `JWT_SECRET`, `ADMIN_INITIAL_PASSWORD` ni
`DB_PASSWORD` al repositorio. Opciones según el despliegue:

1. **Archivo `.env` fuera del repo** (no commiteado, `chmod 600`), cargado por
   el proceso (systemd `EnvironmentFile=`, compose `env_file:`).
   ```ini
   JWT_SECRET=...    # generar con: openssl rand -base64 48
   ADMIN_INITIAL_PASSWORD=...
   DB_USER=...
   DB_PASSWORD=...
   CORS_ALLOWED_ORIGINS=https://app.midominio.com
   BREVO_API_KEY=...
   BREVO_REMITENTE_EMAIL=no-reply@midominio.com
   ```
2. **Secretos de orquestación**: Docker Secrets o el secret manager del
   proveedor (AWS Secrets Manager, Vault, etc.); la app lee variables de entorno,
   así que el encargado de orquestar es quien inyecta el valor.
3. **Rotación del `JWT_SECRET`**: generar uno nuevo (`openssl rand -base64 48`),
   desplegar la instancia con el nuevo valor para emitir/validar y revocar las
   sesiones activas (consulte el flujo de `sesion_version`): al cambiar la clave
   los tokens firmados con la anterior quedan inválidos, así que la rotación debe
   programarse en una ventana en la que se pueda forzar re-login.

## Correo transaccional (Brevo)

El envío de códigos de verificación y de recuperación de contraseña usa la API
transaccional de Brevo. En el perfil `prod` el correo está **siempre encendido**:
sin `BREVO_API_KEY` o `BREVO_REMITENTE_EMAIL` la aplicación no arranca.

- El remitente debe estar **verificado** en la cuenta de Brevo; si no, la API
  responde `400`, el fallo se registra sin el código y la cuenta se crea igual
  (el usuario puede pedir el reenvío).
- Las plantillas viven en el repositorio (`backend/src/main/resources/correo/`),
  así que un cambio de texto se revisa en git y no depende del panel de Brevo.
- El correo se envía **después de confirmar la transacción**: una operación
  revertida no genera correo, y un proveedor caído no revierte una operación ya
  confirmada.

## TLS, proxy y WebSocket

- La app se despliega **siempre detrás de un proxy TLS** (Caddy, nginx,
  Traefik, ALB + ACM, etc.). El proxy termina HTTPS y reenvía hacia el backend
  con `X-Forwarded-*`; el backend activa `server.forward-headers-strategy` para
  construir URLs/`wss` correctos y emite HSTS. Nunca publiques el backend
  directamente en un puerto abierto.
- Los orígenes del WebSocket `/ws` (handshake STOMP) usan la **misma lista**
  `CORS_ALLOWED_ORIGINS` que el REST; en producción es obligatoria y no se
  acepta `*`. El proxy debe reenviar las cabeceras de upgrade
  (`Upgrade`/`Connection`) y soportar `wss`.
- La duración del access token la define `JWT_EXPIRATION_MS` en el despliegue
  (default 1 hora). `docker-compose.yml` levanta backend y web para desarrollo. En producción,
  `docker-compose.prod.yml` levanta el backend y recibe variables desde
  `backend/.env`; configura el proxy TLS por separado. El archivo de entorno
  local no debe versionarse.

Para publicar una URL API común con failover entre backends, despliega el
gateway Caddy independiente descrito en la [guía de gateway HA](gateway-ha.md).
El gateway escucha HTTP de forma interna; TLS sigue terminándose en el ingress
del entorno. La configuración de los dos upstreams queda fuera del repositorio,
en `gateway/.env`.

## Arranque

```bash
# Desde la raíz del repositorio, usando las variables del backend
docker compose --env-file backend/.env -f docker-compose.prod.yml up --build -d

# Alternativa: arranque nativo con variables inyectadas por el entorno
SPRING_PROFILES_ACTIVE=prod java -jar restaurante-backend.jar
```

Si falta una variable obligatoria, el arranque falla indicando cuál falta.
La documentación OpenAPI/Swagger está desactivada en este perfil.
El primer administrador inicia sesión con el correo de `ADMIN_INITIAL_EMAIL` y
la contraseña de `ADMIN_INITIAL_PASSWORD`. Estas variables solo crean la cuenta
si todavía no existe un usuario con rol ADMIN; no cambian las credenciales de
una cuenta existente.

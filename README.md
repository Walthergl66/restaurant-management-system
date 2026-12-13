# Sistema de Gestión de Restaurante (restaurant-management-system)

Sistema integral para la gestión operativa y administrativa de restaurantes: catálogo de productos, salones y mesas, pedidos presenciales, comandas por área de preparación, cuentas, adiciones, anulaciones, facturación, cierres de caja y auditoría.

Repositorio estructurado como **monorepo**: cada componente reside en su propio directorio con su propia documentación, configuración por `.env` y ciclo de vida independiente.

---

## 🏗️ Estructura del Monorepo

```
.
├── backend/            # API REST (Java 25 LTS + Spring Boot 4.1 + PostgreSQL)
│   ├── .env.example    # Plantilla de variables del backend y base de datos
│   ├── Dockerfile      # Imagen Docker optimizada (Eclipse Temurin 25 JRE)
│   ├── pom.xml         # Dependencias Maven y plugins de compilación
│   ├── README.md       # Documentación técnica, endpoints y arquitectura modular
│   └── src/            # Código fuente y migraciones Flyway
├── frontend/           # Aplicación Web (Next.js 16 + React 19 + TypeScript + Tailwind)
│   ├── .env.example    # Plantilla de variables de Next.js (BACKEND_URL)
│   ├── package.json    # Dependencias npm y scripts de ejecución
│   ├── README.md       # Guía de interfaz web, rutas y componentes
│   └── src/            # Vistas (mesas, pedidos, cocina KDS, caja, auditoría)
├── mobile/             # App móvil (Expo 57 + React Native + Expo Router)
│   ├── app.json        # Configuración de Expo (bundle, splash, apiUrl)
│   ├── package.json    # Dependencias npm y scripts (start, android, ios, web)
│   ├── README.md       # Guía de la app móvil (cliente y mesero)
│   └── src/            # Rutas Expo Router, features/ y shared/
├── orquestacion/       # Panel local para presentar y controlar los flujos entre clientes y API
│   ├── server.py       # Inicio de operaciones Python
│   ├── operaciones.py  # Compone los módulos y arranca los puertos
│   ├── config.py       # Configuración y validación del entorno
│   ├── proxy.py        # Proxy HTTP/WebSocket y conmutación entre réplicas
│   ├── estado.py       # Estado en memoria: réplicas, rutas, trazas y sockets
│   ├── docker_cli.py   # Ejecución de Docker con errores legibles
│   ├── sondeo.py       # Sondeo periódico de Docker, frontend y réplicas
│   ├── panel.py        # Rutas y acciones del panel
│   ├── paginas.py      # Páginas HTML de confirmación y mensajes
│   ├── mobile.py       # Inicio de Expo con la URL del canal móvil
│   ├── compose.yml     # Contenedor backend-2 de la presentación
│   ├── .env.example    # Plantilla de configuración del panel
│   ├── requirements-dev.txt # Dependencias de desarrollo y pruebas
│   ├── pytest.ini      # Configuración de pytest
│   ├── tests/          # Pruebas automáticas (pytest)
│   ├── visualizaciones/ # Aplicación Next.js para mapa, tráfico y conexiones
│   └── README.md       # Instalación, demostración y recuperación
├── docs/               # Documentación complementaria (API, carga, producción, escalado)
├── docker-compose.yml  # Configuración para ejecutar el Backend en Docker (lee backend/.env)
└── README.md           # Guía principal del repositorio
```

---

## ⚡ Puesta en Marcha

### 1. Variables de Entorno (Por Módulo)

Cada aplicación gestiona sus variables de manera independiente:

#### Backend
Copia la plantilla y configura la conexión a PostgreSQL:
```bash
cp backend/.env.example backend/.env
```

#### Frontend
Copia la plantilla para la app web:
```bash
cp frontend/.env.example frontend/.env
```

#### App móvil
Copia `mobile/.env.example` a `mobile/.env`. La detección de la IP de Expo permite desarrollo local sin configurar `EXPO_PUBLIC_API_URL`; configura esa variable para builds standalone y añade `EXPO_PUBLIC_MAPBOX_TOKEN` si se usan mapas.

---

### 2. Backend

Tienes dos opciones para ejecutar el backend:

#### Opción A: Con Docker (Recomendado)

`docker compose` levanta el backend y la aplicación web. Configura primero la conexión a la
instancia PostgreSQL externa en `backend/.env`:

```bash
docker compose --env-file backend/.env --env-file frontend/.env up --build -d
```

- API: `http://localhost:8080`.
- Web: `http://localhost:7070` (puerto configurable con `FRONTEND_PORT`).
- Healthcheck: `http://localhost:8080/actuator/health`
- Documentación OpenAPI/Swagger: `http://localhost:8080/swagger-ui.html`

Para detener el backend:

```bash
docker compose down
```

La base de datos debe existir y ser accesible desde el contenedor. Flyway aplica
las migraciones al iniciar el backend; el usuario configurado debe tener los
permisos necesarios sobre esa base. Si PostgreSQL está en el mismo equipo que
Docker, usa `DB_HOST=host.docker.internal`; para otro servidor, indica su host o
IP. La conexión usa TLS (`DB_SSLMODE=require`) por defecto; configura
`DB_SSLMODE=disable` solo si el servidor no ofrece TLS.

#### Opción B: De forma nativa con Maven

Requiere **JDK 25** (Temurin) y Maven 3.9+ (el repo incluye Maven Wrapper):

```bash
cd backend
./mvnw spring-boot:run
```

- La API estará disponible en `http://localhost:8080`.
- Healthcheck: `http://localhost:8080/actuator/health`
- Documentación OpenAPI/Swagger: `http://localhost:8080/swagger-ui.html`

> Variables de entorno: revisa `backend/.env.example`. Las credenciales de la base
> de datos y `JWT_SECRET` **no** se versionan.

---

### 3. Frontend

El frontend se ejecuta directamente en tu máquina con Node.js (22):

```bash
cd frontend
npm install
npm run dev
```

El frontend estará disponible en `http://localhost:3000` y redirige automáticamente las llamadas de API a `http://localhost:8080`.

- Build de producción: `npm run build`
- Lint: `npm run lint`

---

### 4. App móvil (opcional)

La app móvil (Expo SDK 58) cubre dos perfiles: **cliente** (menú, carrito, checkout,
pedidos en vivo, direcciones, métodos de pago) y **mesero** (atención de mesas).

```bash
cd mobile
npm install
npx expo start
```

- Android: `npx expo start --android`
- iOS: `npx expo start --ios`
- Web (Expo): `npx expo start --web`

**Conexión con la API:** la URL base se resuelve en este orden
(`mobile/src/config/environment.ts`):

1. `EXPO_PUBLIC_API_URL` en `mobile/.env` (variable de entorno al bundlear).
2. En desarrollo, la IP del PC deducida del host del dev server de Expo.
3. `extra.apiUrl` de `app.json` (builds sin dev server).
4. Default: `http://localhost:8080/api/v1`.

> En un teléfono físico `localhost` apunta al propio teléfono: por eso el punto 2
> deriva la IP de la máquina de desarrollo. Para forzar otra URL:
> Copia `mobile/.env.example` a `mobile/.env` y define `EXPO_PUBLIC_API_URL=http://192.168.1.50:8080/api/v1`.

---

### 5. Base de Datos (PostgreSQL)

- **Migraciones:** Se aplican automáticamente al iniciar el backend mediante Flyway.
- **Esquema:** 9 schemas por responsabilidad (`seguridad`, `catalogo`, `configuracion`,
  `operaciones`, `comercial`, `tesoreria`, `auditoria`, `delivery`, `archivos`) y 49 tablas
  (al 2026-11-21, migración V23). La fuente de verdad son las migraciones Flyway.
- **Respaldos y restauración:** pendiente de definir. El repositorio ya no incluye scripts de respaldo (la carpeta `database/` se eliminó por decisión del equipo); quien administra la BD compartida los realiza.

---

## 🧪 Pruebas y CI

```bash
cd backend
./mvnw test          # 215 tests (JUnit 5 + Testcontainers con PostgreSQL real)
```

Las pruebas requieren Docker levantado (Testcontainers levanta un PostgreSQL efímero).
El build incluye `ModularityTests` (fronteras entre módulos con Spring Modulith) y
`ArquitecturaTests` (reglas de capas con ArchUnit).

**CI** (`.github/workflows/ci.yml`): en cada push a `main` y en cada PR se compila y
prueban el backend (JDK 25) y se lintea y compila el frontend (Node 22).

---

## 🚀 Despliegue en Producción

Para entornos productivos, utiliza `docker-compose.prod.yml` que valida obligatoriamente variables seguras (`JWT_SECRET`, `ADMIN_INITIAL_EMAIL`, `ADMIN_INITIAL_PASSWORD`, `CORS_ALLOWED_ORIGINS` sin comodines):

```bash
docker compose --env-file backend/.env -f docker-compose.prod.yml up --build -d
```

Consulta más detalles en [docs/operacion/despliegue.md](docs/operacion/despliegue.md).

## Presentación visual de flujos

Para una demostración local con un panel que muestra el tráfico y permite
cambiar rutas de la web y el móvil, encender o detener backends, sigue la
[guía del panel de orquestación](orquestacion/README.md). El panel controla
contenedores Docker reales y sus backends usan PostgreSQL compartido. Es una
herramienta de presentación en desarrollo, separada del gateway de producción.

Documentación complementaria:

- [docs/api/README.md](docs/api/README.md) — endpoints, permisos por rol, errores y WebSocket.
- [docs/operacion/pruebas-carga.md](docs/operacion/pruebas-carga.md) — pruebas de carga.
- [docs/arquitectura/decisiones/escalado.md](docs/arquitectura/decisiones/escalado.md) — criterios de escalado.
- [backend/README.md](backend/README.md) — detalle técnico del API y arquitectura modular.
- [frontend/README.md](frontend/README.md) — rutas y componentes de la web.
- [mobile/README.md](mobile/README.md) — estructura de la app móvil.

## Impresión de comandas

Las comandas se imprimen en las impresoras térmicas del restaurante mediante `print-agent/`, un agente local (Node 24+) que consulta al backend, imprime cada orden y confirma. Usa una cuenta con el rol `IMPRESION`, que no entra a la web. Instalación, formato del ticket y solución de problemas: [docs/operacion/impresion.md](docs/operacion/impresion.md).

## Configuración de entorno

Usa `backend/.env.example`, `frontend/.env.example` y `mobile/.env.example` como plantillas de cada componente. No hay archivos de entorno compartidos en la raíz. Para Compose carga explícitamente `backend/.env` y `frontend/.env` con `--env-file`; para producción basta `backend/.env`.

# =============================================================================
# Imagen del backend (Spring Boot 4.1 / Java 25) - multi-stage.
#
# Construir (desde la raiz del repositorio):
#   docker build -t restaurante-backend:4.1 backend
#
# Ejecutar (ejemplo minimo; las variables se explican mas abajo):
#   docker run -d --name backend-1 -p 8081:8080 \
#     -e DB_HOST=<host-postgres> -e DB_NAME=restaurante -e DB_USER=restaurante \
#     -e DB_PASSWORD=<clave> -e DB_SSLMODE=disable -e JWT_SECRET=<min. 32 caracteres> \
#     -e SPRING_PROFILES_ACTIVE=dev restaurante-backend:4.1
# =============================================================================

# ---- Etapa 1: build -------------------------------------------------------
# Imagen base de compilacion: Eclipse Temurin JDK 25 (incluye javac). Maven no va
# instalado: se usa el Maven Wrapper del repositorio, con la version fijada en
# .mvn/wrapper.
FROM eclipse-temurin:25-jdk AS build
WORKDIR /app

# Instalacion de dependencias: se copia primero SOLO lo que define dependencias
# (wrapper + pom.xml) y se resuelven con dependency:go-offline. Mientras el pom
# no cambie, Docker reutiliza esta capa y no vuelve a descargar de Maven Central.
COPY .mvn .mvn
COPY mvnw pom.xml ./
# Fix Windows line endings and make executable
RUN sed -i 's/\r//' mvnw && chmod +x mvnw && ./mvnw -q -B dependency:go-offline

# Compilacion: el codigo fuente se copia despues para no invalidar la capa anterior.
# Las pruebas (Testcontainers, necesitan Docker) se ejecutan en CI, no al construir
# la imagen. Resultado: target/*.jar ejecutable (Spring Boot fat jar).
COPY src src
RUN ./mvnw -q -B clean package -DskipTests

# ---- Etapa 2: runtime -----------------------------------------------------
# Imagen base de ejecucion: Eclipse Temurin JRE 25 (sin compilador ni Maven; el
# codigo fuente y las dependencias de build no llegan a la imagen final).
FROM eclipse-temurin:25-jre
WORKDIR /app
# Unico paquete del sistema: curl, que usa el HEALTHCHECK. El proceso corre con un
# usuario sin privilegios (uid 1001), no como root.
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 1001 restaurante
COPY --from=build /app/target/*.jar app.jar
USER restaurante

# Puerto: la aplicacion escucha en SERVER_PORT (8080 por defecto). EXPOSE solo
# documenta; se publica con -p <puerto-host>:8080. Si se cambia SERVER_PORT hay que
# cambiar tambien la URL del HEALTHCHECK.
EXPOSE 8080

# Variables de entorno (NINGUNA se fija en la imagen: se pasan al ejecutar con -e,
# --env-file o Compose; los secretos nunca se copian a la imagen, ver .dockerignore).
#   Base de datos PostgreSQL:
#     DB_HOST (localhost), DB_PORT (5432), DB_NAME (restaurante), DB_USER (restaurante),
#     DB_PASSWORD (obligatoria, sin valor por defecto), DB_SSLMODE (require)
#   Seguridad:
#     JWT_SECRET (obligatoria, minimo 32 caracteres), JWT_EXPIRATION_MS,
#     JWT_REFRESH_EXPIRATION_MS, ADMIN_INITIAL_EMAIL y ADMIN_INITIAL_PASSWORD
#     (administrador inicial; obligatorias en prod),
#     CORS_ALLOWED_ORIGINS (obligatoria en prod, no puede ser '*')
#   Aplicacion:
#     SPRING_PROFILES_ACTIVE (dev | prod; sin perfil arranca en modo restrictivo),
#     SERVER_PORT (8080), APP_ZONA_HORARIA (America/Guayaquil),
#     INSTANCE_ID (identifica la replica en los logs; por defecto el HOSTNAME del contenedor)
#   Integraciones opcionales (el valor vacio las desactiva):
#     BREVO_HABILITADO, BREVO_API_KEY, BREVO_REMITENTE_EMAIL, ORS_API_KEY,
#     R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
#     APP_MEDIA_PUBLIC_URL, AGENTE_IMPRESION_CLAVE
# Lista completa y significado: backend/.env.example y backend/README.md.

# Control de salud: Docker marca el contenedor como healthy cuando el endpoint
# responde 200. Flyway ya aplico las migraciones antes de que Tomcat acepte peticiones.
HEALTHCHECK --interval=10s --timeout=5s --retries=10 --start-period=40s CMD curl -f http://localhost:8080/actuator/health || exit 1

# Comando de arranque: ejecuta el jar con la JVM (forma exec: la JVM es el proceso 1
# y recibe SIGTERM, lo que permite el apagado ordenado de Spring).
ENTRYPOINT ["java", "-jar", "/app/app.jar"]

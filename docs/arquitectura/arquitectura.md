# Arquitectura del sistema

## Vista general

Monorepo con tres clientes/componentes principales: API Spring Boot modular, aplicaciÃ³n web Next.js y aplicaciÃ³n mÃ³vil Expo. La API persiste en PostgreSQL externo. La web enruta `/api/*` al backend; la app mÃ³vil usa la URL de API configurada para su entorno.

```mermaid
flowchart LR
  Web[Web Next.js] -->|HTTP /api| API[API Spring Boot]
  Mobile[App mÃ³vil Expo] -->|HTTP| API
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

El backend implementa un monolito modular con Spring Modulith. Los mÃ³dulos de dominio encapsulan web, aplicaciÃ³n, dominio e infraestructura cuando corresponde. Los contratos HTTP se exponen mediante controladores y DTO; repositorios JPA conectan dominio/aplicaciÃ³n con PostgreSQL. Flyway versiona el esquema. Seguridad basada en Spring Security y JWT reside principalmente en usuarios.

## Clientes

La web utiliza Next.js App Router, mÃ³dulos por feature y un cliente HTTP comÃºn; el rewrite de Next evita que el navegador necesite conocer el host interno del backend. La app mÃ³vil organiza rutas Expo y mÃ³dulos compartidos/funcionales; su direcciÃ³n API se resuelve segÃºn la configuraciÃ³n del cliente.

Web y Expo usan el mismo logo transparente aprobado de Estación Burger, empaquetado en cada cliente como `frontend/public/estacion-burger-identidad.png` y `mobile/assets/estacion-burger-identidad.png`. En web identifica el acceso y los shells autenticados; en móvil aparece en los formularios de acceso y en encabezados operativos. La configuración Expo reutiliza el archivo móvil para el icono, el icono adaptativo Android, el favicon y la pantalla de inicio. En ambos clientes cambia el arte del logo; los fondos y la composición existente del login se conservan.

Para despliegues con dos instancias API, el gateway opcional Caddy ofrece un
origen estable y conmuta entre ellas mediante health checks HTTP. Se ejecuta
independientemente de los backends; véase la [guía operativa del gateway](../operacion/gateway-ha.md).

## Despliegue

Docker Compose ejecuta backend y web. PostgreSQL es un servicio externo y debe estar disponible antes de que arranque la API. La API aplica migraciones al inicio. ProducciÃ³n y variables sensibles se configuran segÃºn [produccion.md](../operacion/despliegue.md).

## LÃ­mites conocidos

La topologÃ­a real de producciÃ³n, proveedor cloud, terminaciÃ³n TLS, dominios, escalado horizontal y alta disponibilidad dependen del entorno y deben confirmarse con su operador.


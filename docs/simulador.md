# Simulador de exámenes IS803

Aplicación web estática situada en [`simulador/`](../simulador/index.html) para practicar contratos JSON, validación, transformación de datos, integración HTTP y operaciones de restaurante en TypeScript o Python.

## Uso

Sirve la carpeta con HTTP local y abre la dirección en un navegador moderno. Elige TypeScript o Python. La sesión empieza siempre en el nivel 1 y presenta sus cinco ejercicios en orden aleatorio. Al pasar todas las verificaciones de un ejercicio, avanza automáticamente al siguiente; al completar los cinco ejercicios, continúa al nivel siguiente. Tras el décimo nivel, muestra el resultado de la sesión. Se puede restaurar la plantilla o salir, lo que reinicia la práctica.

## Componentes y ejecución

- `index.html` contiene la interfaz, el selector de lenguaje y carga las hojas de estilo y scripts.
- `style.css` define presentación adaptable a distintos anchos de pantalla.
- `cases.js` conserva los 50 casos originales. `casos-proyecto.js` reemplaza los primeros cinco niveles por escenarios de contratos, pedidos, anulaciones, reservas, normalización y operaciones HTTP. `casos-guias.js` reemplaza los últimos cinco niveles por escenarios de las guías de los grupos 02 a 07 sobre eventos, contenedores, CI, proxy, observabilidad y resiliencia.
- `app.js` mezcla los ejercicios de cada nivel, exige resolverlos en secuencia y avanza automáticamente entre ejercicios y niveles.
- `worker.js` ejecuta el código del usuario en un Web Worker aislado de la interfaz. TypeScript compila en el navegador. Python se ejecuta con Pyodide.

No requiere servidor de aplicación, base de datos ni conexión con el backend del restaurante. Los retos verifican funciones sobre datos JSON ficticios y modelan reglas de los proyectos. No ejecutan una API completa, Docker, NGINX, CI ni servicios reales. La página debe servirse por HTTP local para que el navegador permita iniciar el Web Worker. Si el worker no puede iniciarse o informa un error, el simulador presenta un mensaje en la interfaz. La verificación necesita acceso a jsDelivr para cargar TypeScript o Pyodide. Desde la raíz del repositorio se puede iniciar un servidor HTTP local con:

```powershell
py -m http.server 8000 --bind 127.0.0.1
```

Luego abre `http://127.0.0.1:8000/simulador/`. Una vez descargado Pyodide, el entorno puede conservar sus recursos en la caché del navegador. Si la solución pasa todos los casos, la interfaz muestra la cuenta regresiva de cinco segundos antes de avanzar automáticamente.

## Alcance

Los ejercicios usan entradas ficticias autocontenidas. El verificador compara las salidas de `resolver` con resultados esperados del caso; comprueba el comportamiento definido para esos ejemplos, no la integración con los servicios reales ni la corrección para toda entrada posible. La sesión y sus puntuaciones no se sincronizan entre dispositivos. Los niveles progresan desde contratos y flujos de pedidos hasta eventos, despliegue simulado, observabilidad y resiliencia.

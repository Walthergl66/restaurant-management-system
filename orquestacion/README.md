# Panel de orquestación de la presentación

Panel local para enseñar el recorrido de la web y la aplicación Expo, observar
las peticiones HTTP y WebSocket, alternar rutas por cliente y controlar en
Docker los dos backends de presentación. La web y el móvil entran por puertos
separados, lo que permite mostrar cómo una petición cambia de réplica.

## Requisitos

- Python 3.11 o posterior y Node.js 22.13 o posterior para Next.js y Expo. Instala
  dependencias Python con `python -m pip install -r requirements.txt` y las de
  la interfaz Next.js con `npm ci` en `orquestacion/visualizaciones/`.
- Docker Desktop en ejecución, el Compose de desarrollo (`docker-compose.yml`)
  levantado y la imagen de backend ya construida.
- `backend/.env` y `frontend/.env`, necesarios para crear la segunda réplica a
  partir del Compose existente. El backend debe poder acceder a PostgreSQL.

El panel está pensado para una presentación en un equipo local y un entorno de
desarrollo. No es un reemplazo de Caddy ni una configuración de producción.

## Inicio

Desde la raíz del repositorio, levanta primero el backend 1 y Next.js. Si ya
están funcionando, puedes usar el comando para evitar reconstruir las imágenes:

```powershell
docker compose --env-file backend/.env --env-file frontend/.env up -d
```

Prepara el segundo contenedor una vez. El comando lo crea **apagado** y usa la
imagen local `restaurant-management-system-backend` que comparte el Compose
principal; no reconstruye la imagen ni ejecuta PostgreSQL:

```powershell
cd orquestacion
docker compose --env-file ../backend/.env --env-file ../frontend/.env -f ../docker-compose.yml -f compose.yml create --no-build --no-recreate backend-2
python -m pip install -r requirements.txt
python server.py
```

En otra terminal, desde `orquestacion/visualizaciones/`, ejecuta `npm ci`,
`npm run build` y `npm start`. Next.js atiende en `127.0.0.1:9192` y Python
lo publica mediante su entrada local.

Abre el panel en [http://127.0.0.1:9191](http://127.0.0.1:9191). Deja esa
terminal abierta mientras uses la presentación. Si vas a probar la app en un
teléfono, configura primero `MOBILE_HOST` como se indica abajo, antes de iniciar
el panel. Con las dependencias de `mobile/` ya instaladas, inicia Expo en una
segunda terminal:

```powershell
cd orquestacion
python mobile.py
```

Escanea el código QR de Expo. Usa [http://localhost:7071](http://localhost:7071)
para presentar la web. El frontend original continúa disponible en
`http://localhost:7070`.

## Rutas del diagrama

```mermaid
flowchart LR
  Browser[Web de presentación :7071] -->|/api/* y /ws| Orchestrator[Canal web]
  Expo[App móvil Expo] -->|/api/* y /ws :2325| Orchestrator
  Orchestrator -->|preferido por web| A[Backend 1 :8080]
  Orchestrator -->|preferido por móvil| B[Backend 2 :8082]
  A --> DB[(PostgreSQL compartido)]
  B --> DB
  Orchestrator -->|páginas y archivos| Next[Next.js :7070]
```

- **Web, puerto 7071.** El canal sirve páginas y archivos desde Next.js en
  `7070`. Reenvía `/api/*` y `/ws` al backend sano. Su preferencia es backend 1.
- **App móvil, puerto 2325.** Expo recibe su URL de API desde el comando
  `python mobile.py`. El canal reenvía `/api/*` y `/ws` al backend sano; su
  preferencia es backend 2.
- **Backends, puertos 8080 y 8082.** El primero es el contenedor del Compose
  principal. El segundo se crea con el comando de preparación anterior y aparece apagado hasta
  que se encienda desde el panel. Ambos usan la configuración del backend
  (`backend/.env`) y PostgreSQL compartido.
- **Panel, puerto 9191.** Se enlaza solo a `127.0.0.1`. Presenta el estado de
  Docker y de los chequeos `/actuator/health` y `/api/ready`. La segunda sonda
  informa si la instancia puede consultar PostgreSQL. El registro conserva en
  memoria las últimas 100 llamadas API, con hora, canal, método, ruta, destino,
  estado y duración. No guarda encabezados de autenticación, cuerpo ni query.

El nodo PostgreSQL refleja las sondas que el backend declara, no una conexión
directa del panel a la base. El registro solo ve las llamadas API y WebSocket
que pasan por `7071` o `2325`, incluidas las conexiones a `/ws`. El resto de las
páginas de web las sirve Next.js. Al cambiar de ruta se cierran los WebSockets
asociados a esa combinación. Las peticiones nuevas usan la primera ruta que
esté habilitada y sana.

El botón «Probar flujo» consulta `/api/ready` por los dos canales y etiqueta
esas filas como pruebas. El sondeo del mapa y el acceso directo a
`7070`/`8080`/`8082` no aparecen en el registro. Las escrituras no se reintentan
al fallar. Una operación en curso puede terminar o fallar durante un corte.

En «Administrar conexiones» puedes agregar o quitar una de las cuatro rutas existentes,
eligiendo canal web o móvil y backend 1 o 2. El panel no crea destinos o servicios nuevos.

## Conectar un teléfono en la red local

Por defecto, `MOBILE_HOST` es `127.0.0.1`, adecuado para Expo Web en el equipo
del panel. Para probar en un teléfono, copia `.env.example` como `.env` y
establece la IPv4 LAN concreta del PC, por ejemplo `192.168.1.50`:

```powershell
Copy-Item .env.example .env
```

Edita `orquestacion/.env` con un editor y guarda
`MOBILE_HOST=192.168.1.50`. Luego inicia `python server.py` y, en otra terminal, ejecuta
`python mobile.py` y escanea el nuevo QR. El API móvil y Expo deberán alcanzar
esta IP y el puerto `2325`. Autoriza Expo y el puerto 2325 en el firewall de la
red privada si Windows lo solicita. No uses `0.0.0.0` como `MOBILE_HOST`.
El panel de control continúa accesible solo desde el PC.

## Encender, cortar y restaurar

- Cada interruptor corta o habilita el camino de un cliente a una réplica. Si
  ambos caminos de ese canal se cortan, la API responde `503` hasta que vuelva
  una ruta sana.
- Los cortes de ruta se guardan en memoria. Puedes habilitar manualmente cada
  interruptor o reiniciar el panel para restaurar todos los caminos. Reiniciar
  el panel conserva el estado de Docker de los backends.
- «Apagar ambos» detiene los contenedores reales `restaurante-backend` y
  `restaurante-backend-2` en Docker. Por tanto, también afecta a la API directa
  en `8080` y `8082`, al Compose principal y a cualquier cliente que los use.
- Para recuperar el servicio, enciende backend 1 o ambos y espera a que se
  marquen «En línea». El backend vuelve a estar listo cuando `/api/ready` y
  `/actuator/health` responden correctamente. Spring ejecuta Flyway y tareas al
  arrancar. Usa la configuración real de `backend/.env` y la base compartida.
- La instancia 2 arranca sin publicar su puerto fuera de `127.0.0.1:8082`.
  Ambas instancias pueden ejecutar migraciones y tareas sobre la base
  compartida. No enciendas la segunda en producción ni en un entorno sensible
  sin revisar sus efectos operativos.
- Para apagar la presentación, detén `python server.py` con `Ctrl+C`
  y la de Expo. Para quitar el contenedor 2 creado para esta presentación,
  desde `orquestacion/` ejecuta
  `docker compose --env-file ../backend/.env --env-file ../frontend/.env -f ../docker-compose.yml -f compose.yml rm -f backend-2`.
  Esta limpieza no borra la base de datos. El panel no crea ni gestiona la base.

## Estructura y comprobación

`operaciones.py` administra las conexiones, Docker y el proxy HTTP/WebSocket.
`server.py` inicia el servicio Python. La carpeta `visualizaciones/` contiene
la aplicación Next.js, con componentes que se generan en el servidor y
formularios para las acciones. La página se actualiza cada cinco segundos.
La interfaz requiere Next.js y Node.js. `mobile.py` inicia Expo, que también
requiere Node.js y las dependencias instaladas en `mobile/`.

La compilación de la vista se ejecuta con `npm run build` desde
`orquestacion/visualizaciones/`. El código Python se comprueba con
`python -m py_compile server.py operaciones.py visualizacion.py mobile.py`.

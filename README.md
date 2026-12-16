# ShipNow API

API REST de **ShipNow**, una plataforma de envíos. Gestiona **usuarios** (clientes, repartidores y administradores), **productos**, **envíos** (pedidos y sus entregas, con seguimiento por código) y los **archivos** asociados: documentos de usuario y comprobantes de entrega.

Es el proyecto integrador del curso de Backend. Integra:
- arquitectura por capas;
- mocking de datos;
- manejo centralizado de errores;
- logging con Winston;
- documentación con Swagger;
- testing funcional;
- carga de archivos con Multer;
- preparación para producción;
- Docker.

| | |
|---|---|
| 📘 **Documentación interactiva** | `http://localhost:8080/api/docs` |
| ❤️ **Health check** | `http://localhost:8080/health` |
| 🧪 **Tests** | `npm test` (154 tests funcionales) |
| 🐳 **Docker** | `docker compose up --build` (API + MongoDB) |

---

## Índice

1. [Tecnologías](#tecnologías)
2. [Arquitectura](#arquitectura)
3. [Variables de entorno](#variables-de-entorno)
4. [Instalación y ejecución local](#instalación-y-ejecución-local)
5. [Docker](#docker)
6. [Swagger](#swagger)
7. [Endpoints principales](#endpoints-principales)
8. [Respuestas y manejo de errores](#respuestas-y-manejo-de-errores)
9. [Mocks y datos de prueba](#mocks-y-datos-de-prueba)
10. [Carga de archivos (Multer)](#carga-de-archivos-multer)
11. [Logging (Winston)](#logging-winston)
12. [Performance y producción](#performance-y-producción)
13. [Testing](#testing)
14. [Qué no se sube al repositorio](#qué-no-se-sube-al-repositorio)

---

## Tecnologías

| Área | Herramientas |
|---|---|
| Runtime y framework | **Node.js** 20+ (ES Modules) y **Express** 4 |
| Base de datos | **MongoDB** (Atlas, local o en Docker) con **Mongoose** 8 |
| Configuración | **dotenv**, con validación propia al arrancar |
| Logging | **Winston** y **winston-daily-rotate-file** |
| Documentación | **OpenAPI 3.0** y **swagger-ui-express** |
| Archivos | **Multer** |
| Datos de prueba | **@faker-js/faker** (locale español) |
| Testing | **Mocha**, **Chai** y **Supertest** |
| Performance | **compression** (gzip) |
| Contenedores | **Docker** (multi-stage) y **Docker Compose** |

---

## Arquitectura

Arquitectura **por capas**. Cada petición recorre siempre el mismo camino, y cada capa tiene una sola responsabilidad:

```
Petición HTTP
   │
   ▼
Router ─────────── solo conecta el path con el controller (y con Multer en las cargas)
   │
   ▼
Controller ─────── lee req (params, query, body, file), llama al service y responde
   │                no valida, no tiene lógica de negocio, no usa Mongoose ni try/catch
   ▼
Service ────────── reglas de negocio y validaciones; lanza errores del dominio
   │                no conoce Express (req/res) ni Mongoose
   ▼
Repository ─────── único lugar que habla con MongoDB (Mongoose) o con el disco (archivos)
   │
   ▼
Model ──────────── esquemas de Mongoose (solo estructura)
```

Los errores de cualquier capa llegan, vía `asyncHandler` y `next(error)`, al **middleware global de errores**, que es el único que arma las respuestas de error.

### Estructura de carpetas

```
src/
├── app.js                   # crea la app de Express (sin levantar el servidor: la usan los tests)
├── server.js                # arranque: config → MongoDB → listen; apagado ordenado
├── config/
│   ├── env.config.js        # único acceso a process.env: carga y valida las variables
│   ├── db.config.js         # conexión a MongoDB
│   ├── logger.factory.js    # configuración única de Winston
│   ├── logger.js            # instancia compartida del logger
│   ├── multer.config.js     # configuración única de Multer (carpetas, nombres, tipos, tamaño, errores)
│   └── swagger.config.js    # especificación OpenAPI
├── constants/index.js       # roles, estados, prioridades, límites... (Object.freeze)
├── routes/                  # un router por módulo + index.js (monta los routers según el entorno)
├── controllers/
├── services/
├── repositories/            # MongoDB (Mongoose) y file-storage (disco)
├── models/
├── middlewares/             # errores, 404 y log de peticiones HTTP
├── errors/                  # diccionario de errores + errores personalizados del dominio
├── docs/                    # documentación OpenAPI por módulo, schemas y helpers
└── utils/                   # asyncHandler, respuestas, paginación, validadores, generadores de mocks...
tests/                       # tests funcionales por módulo + helpers + setup
logs/                        # logs generados (ignorados por Git)
uploads/                     # archivos subidos (ignorados por Git)
```

### Service vs. Repository

- **El Repository sabe *cómo* se guardan y se buscan los datos.**
  - Aplica filtros por defecto, como excluir los borrados lógicos (`isDeleted`).
  - Aplica proyecciones: nunca devuelve `password`, y los listados no traen documentos ni comprobantes.
  - Hace los `populate` con solo los campos públicos.
  - Pagina con `.lean()`.
  - Hace las inserciones masivas y el rollback.
  - Mueve y borra archivos en el disco.
- **El Service sabe *qué* se puede hacer con esos datos.**
  - Calcula el estado de un producto según su stock y el total de un pedido.
  - Controla las transiciones de estado de un pedido y la entrega asociada.
  - Valida roles y que no se quede el sistema sin el último administrador.
  - Valida que un pedido solo se edite mientras está `PENDING` y que un repartidor tenga vehículo.
  - Valida archivos y tipos de documento.
  - Arma los datos de los mocks.

Gracias a esto, los services se pueden testear sin Express y la base de datos se puede cambiar tocando solo los repositories.

### Envíos: pedidos y entregas

Un **envío** se modela con dos entidades:

| Entidad | Para qué |
|---|---|
| **Order** (pedido) | Lo crea el cliente (`USER`): ítems, total calculado, dirección, prioridad y estado |
| **Delivery** (entrega) | Se crea al confirmar el pedido: repartidor (`COURIER`), estado de la entrega, código de seguimiento, fecha estimada y comprobantes |

```
PENDING ──► CONFIRMED ──► IN_TRANSIT ──► DELIVERED
   │           │  (crea la entrega      (requiere        (entrega DELIVERED
   │           │   UNASSIGNED)           repartidor)       con deliveredAt)
   └───────────┴──► CANCELLED  (si tenía entrega, pasa a FAILED)
```

---

## Variables de entorno

Todas se leen y validan en `src/config/env.config.js`, el único archivo que usa `process.env`. **Si falta una variable obligatoria o alguna tiene un valor inválido, la app no arranca** y muestra el motivo como log `fatal`.

| Variable | Obligatoria | Por defecto | Descripción |
|---|---|---|---|
| `PORT` | ✅ | — | Puerto HTTP (en Docker, `8080`) |
| `MONGODB_URI` | ✅ | — | URI de MongoDB (`mongodb://` o `mongodb+srv://`) |
| `NODE_ENV` | ✅ | — | `development`, `test` o `production` |
| `LOG_LEVEL` | — | `debug` en desarrollo, `info` en el resto | `debug`, `http`, `info`, `warning`, `error` o `fatal` |
| `LOG_CONSOLE` | — | `true` en desarrollo, `false` en el resto | Muestra toda la actividad por consola. Fuera de desarrollo, la consola solo muestra los `fatal`. |
| `PUBLIC_URL` | — | `http://localhost:<PORT>` | URL pública de la API (la usa Swagger) |
| `ENABLE_SWAGGER` | — | `true` | Habilita `/api/docs` |
| `ENABLE_MOCKS` | — | `false` en producción, `true` en el resto | Habilita `/api/mocks/*` |
| `ENABLE_LOGGER_TEST` | — | `false` en producción, `true` en el resto | Habilita `/api/loggerTest` |

- **JWT:** no aplica, porque esta versión de la API no tiene autenticación.
- **Servicios externos:** el único es MongoDB.

Hay una plantilla por entorno, con todas las variables y sin valores reales:

| Archivo | Uso |
|---|---|
| `.env.example` → `.env` | Desarrollo (`npm run dev`) |
| `.env.test.example` → `.env.test` | Tests (`npm test`). La base **tiene que terminar en `_test`**. |
| `.env.production.example` → `.env.production` | Producción, o `docker run` contra una base externa como Atlas |

---

## Instalación y ejecución local

**Requisitos:** Node.js 20 o superior y una base MongoDB (Atlas o local).

```bash
git clone https://github.com/martuledesma/BackendIII.git
cd BackendIII
npm install

cp .env.example .env        # completar MONGODB_URI
npm run dev                 # con recarga automática (o npm start)
```

Al arrancar, la consola muestra:

```
[info]    Conexión a MongoDB establecida (base "shipnow")
[info]    Endpoints internos: Swagger ON · Mocks ON · Logger test ON
[info]    Servidor ShipNow escuchando en el puerto 8080 (development)
[info]    Documentación disponible en http://localhost:8080/api/docs
```

Para probar con datos, cargá un set completo y relacionado con `curl -X POST "http://localhost:8080/api/mocks/seed?entity=all&qty=10"`.

| Script | Qué hace |
|---|---|
| `npm run dev` | Desarrollo con recarga automática (`node --watch`) |
| `npm start` | Producción (`node src/server.js`) |
| `npm test` | Suite de tests (`NODE_ENV=test`, base de testing) |
| `npm run docker:build` | Construye la imagen `shipnow-api` |
| `npm run docker:run` | Ejecuta la imagen con `.env.production` |

---

## Docker

### Opción 1: Docker Compose (API + MongoDB, recomendada)

```bash
docker compose up --build
```

No hace falta ningún archivo `.env`. `docker-compose.yml` levanta dos servicios:

| Servicio | Imagen | Detalle |
|---|---|---|
| `mongo` | `mongo:7` | Datos en el volumen `mongo-data`. Tiene un **healthcheck** (`db.adminCommand('ping')`). |
| `api` | `shipnow-api` (se construye desde el Dockerfile) | Tiene **`depends_on: condition: service_healthy`**: **no arranca hasta que MongoDB esté listo**. Expone el puerto **8080**. Logs y uploads van en los volúmenes `shipnow-logs` y `shipnow-uploads`. |

Las variables tienen valores por defecto y se pueden cambiar desde el entorno, por ejemplo con `API_PORT=3000 LOG_CONSOLE=true docker compose up`. La API corre en modo `production`, así que mocks y logger test están deshabilitados.

```bash
curl http://localhost:8080/health                  # {"status":"success","payload":{"status":"ok",...,"database":"connected"}}
open http://localhost:8080/api/docs                # Swagger
docker compose ps                                  # ambos servicios "healthy"
docker compose down                                # detener (agregá -v para borrar también los datos)
```

### Opción 2: `docker run` con una base externa (Atlas)

```bash
cp .env.production.example .env.production         # completar MONGODB_URI
docker build -t shipnow-api .                      # o: npm run docker:build
docker run --rm --name shipnow-api -p 8080:8080 --env-file .env.production shipnow-api
```

### La imagen

**`Dockerfile` (multi-stage):**
1. La etapa **`deps`** instala solo las dependencias de producción (`npm ci --omit=dev`) y se descarta.
2. La etapa **`runtime`** copia `node_modules`, `package.json` y `src/`, sin caché de npm, tests ni archivos de desarrollo.
3. La imagen final corre como el usuario **`node`**, sin privilegios de root, expone el **8080**, define un **`HEALTHCHECK`** contra `/health` y arranca con `npm start`.

**`.dockerignore`** deja afuera de la imagen `node_modules`, **todos los `.env*`**, `.git`, `logs`, `uploads`, `coverage`, `tests`, temporales y archivos de desarrollo.

**Variables.** Nunca se copian a la imagen: llegan con `--env-file`, con el bloque `environment` de compose o desde la plataforma de despliegue.

**Apagado ordenado.** Con `docker stop` (SIGTERM), la API deja de aceptar conexiones, termina las peticiones en curso, cierra MongoDB y escribe los logs pendientes.

---

## Swagger

- **UI interactiva:** `http://localhost:8080/api/docs` (o `<PUBLIC_URL>/api/docs`).
- **Especificación JSON:** `/api/docs.json`, para importar en Postman o Insomnia.

La documentación está agrupada por tags: **Health**, **Users**, **Products**, **Orders** (envíos), **Deliveries** (entregas y tracking), **Uploads** (archivos), **Mocks** y **Logger**. Cada endpoint indica:
- el método, la ruta y una descripción;
- los parámetros de ruta y de query;
- el body con un ejemplo (`multipart/form-data` en las cargas);
- la respuesta exitosa;
- **todas las respuestas de error posibles**, con un ejemplo por código.

Tiene **34 schemas reutilizables**, entre ellos:
- Entidades: `User`, `Order` (envío), `OrderItem`, `Delivery`, `TrackingInfo`, `FileMetadata`, `Health`.
- Respuestas: `SuccessResponse`, `ErrorResponse`, `Pagination`.
- Entradas: los `*Input` de cada operación.

**Coincide con las rutas reales:**
- Las 34 operaciones documentadas son las mismas 34 rutas de los routers.
- Los enums salen de `src/constants`, los códigos de error del diccionario real y los status HTTP de ese mismo diccionario.
- Si los endpoints internos están deshabilitados, no aparecen en la documentación.
- `tests/docs.test.js` llama a la API real con los casos documentados para comprobarlo.

---

## Endpoints principales

Detalle completo en Swagger. Todas las rutas empiezan con `/api`, salvo `/health`.

### Health

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/health` · `/api/health` | Estado, entorno, versión, uptime, timestamp y conexión a MongoDB. Responde 503 si no hay base. |

### Usuarios — `/api/users`

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/users` | Listado **paginado**. Filtro `?role=`. |
| GET | `/api/users/:uid` | Detalle, con sus documentos |
| POST | `/api/users` | Crear. `COURIER` requiere `courierProfile.vehicle`. |
| PUT | `/api/users/:uid` | Modificar `firstName`, `lastName`, `phone`, `role` o `courierProfile` |
| DELETE | `/api/users/:uid` | Borrado lógico (no se puede eliminar al último `ADMIN`) |

### Envíos: pedidos — `/api/orders`

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/orders` | Listado **paginado**. Filtros `?status=`, `?priority=` y `?user=`. |
| GET | `/api/orders/:oid` | Detalle, con el cliente |
| POST | `/api/orders` | Crear (`PENDING`, total calculado). El `user` tiene que ser un cliente `USER`. |
| PUT | `/api/orders/:oid` | Modificar ítems, dirección o prioridad (solo `PENDING`) |
| DELETE | `/api/orders/:oid` | Eliminar (solo `PENDING`) |
| PATCH | `/api/orders/:oid/status` | Cambiar el estado según las transiciones permitidas; actualiza la entrega |

### Envíos: entregas y tracking — `/api/deliveries`

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/deliveries` | Listado **paginado**. Filtros `?status=`, `?order=` y `?courier=`. |
| GET | `/api/deliveries/:did` | Detalle, con el pedido, el repartidor y los comprobantes |
| GET | `/api/deliveries/tracking/:trackingCode` | **Seguimiento público** (ej. `SN-5X1PBU00IZ`), sin datos del cliente |

### Archivos — documentos y comprobantes

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/users/:uid/documents` | Subir un documento (campos `document` y `documentType`) |
| GET | `/api/users/:uid/documents` | Listar los documentos del usuario |
| GET | `/api/users/:uid/documents/:docId/file` | Descargar un documento |
| POST | `/api/deliveries/:did/proofs` | Subir un comprobante (campo `proof` y `documentType` opcional) |
| GET | `/api/deliveries/:did/proofs` | Listar los comprobantes de la entrega |
| GET | `/api/deliveries/:did/proofs/:proofId/file` | Descargar un comprobante |

### Productos — `/api/products`

CRUD completo (`GET`, `POST`, `GET/PUT/DELETE /:pid`). El listado es **paginado**, con `?category=` y `?includeOutOfStock=`.

### Endpoints internos (fuera de producción)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/mocks/users` · `/couriers` · `/orders` · `/deliveries` · `/dataset` | Generan datos falsos **sin guardarlos** |
| POST | `/api/mocks/seed` | Inserta datos de prueba en MongoDB |
| DELETE | `/api/mocks/seed` | Borra solo los datos de prueba (`isMock: true`) |
| GET | `/api/loggerTest` | Emite un log de cada nivel (herramienta de validación) |

---

## Respuestas y manejo de errores

**Éxito:**
- En general: `{ "status": "success", "payload": ... }`.
- En los listados, `payload` es `{ items, pagination }`.
- Las eliminaciones responden `204` sin cuerpo.

**Error:** todas las respuestas de error tienen la misma estructura y las arma **solo** el middleware global (`src/middlewares/error.middleware.js`):

```json
{
  "status": "error",
  "error": {
    "code": "ORDER_NOT_FOUND",
    "message": "No existe un pedido con id 6739f1c2a8b4e5d6f7a8b9c0",
    "statusCode": 404,
    "details": { "id": "6739f1c2a8b4e5d6f7a8b9c0" },
    "path": "/api/orders/6739f1c2a8b4e5d6f7a8b9c0",
    "method": "GET",
    "timestamp": "2026-12-16T20:00:00.000Z"
  }
}
```

La capa de errores tiene cuatro piezas:

- **Diccionario** (`src/errors/errors.dictionary.js`): cada error tiene un `code` estable, el `statusCode` y un mensaje.
- **Errores personalizados** (`src/errors/custom-errors.js`): todos heredan de `AppError`. Algunos ejemplos son `OrderNotFoundError`, `InvalidStatusError`, `InvalidStatusTransitionError`, `FileRequiredError`, `InvalidFileTypeError` e `InvalidMockQuantityError`.
- **Detección en la capa que corresponde:** los services validan y lanzan el error, y los controllers lo derivan con `asyncHandler`.
- **El middleware también traduce errores de librerías:**
  - JSON mal formado o demasiado grande.
  - `CastError` y `ValidationError` de Mongoose.
  - Clave duplicada (`11000`).
  - Errores de Multer.
  - MongoDB caído.

  Cualquier otra excepción responde `500 INTERNAL_ERROR`, sin exponer detalles internos en producción.

| Caso | Códigos |
|---|---|
| Datos inválidos (400) | `MISSING_FIELDS`, `INVALID_FIELD`, `INVALID_ID`, `INVALID_JSON`, `INVALID_QUERY_PARAM`, `INVALID_PAGINATION`, `INVALID_ROLE`, `INVALID_PRIORITY`, `NO_UPDATABLE_FIELDS`, `COURIER_PROFILE_REQUIRED`, `INVALID_TRACKING_CODE` |
| Estado inválido | `INVALID_STATUS` (400) y `INVALID_STATUS_TRANSITION`, `ORDER_NOT_EDITABLE`, `COURIER_NOT_ASSIGNED` (409) |
| Recurso no encontrado (404) | `USER_NOT_FOUND`, `ORDER_NOT_FOUND`, `DELIVERY_NOT_FOUND`, `PRODUCT_NOT_FOUND`, `TRACKING_NOT_FOUND`, `DOCUMENT_NOT_FOUND`, `ROUTE_NOT_FOUND` |
| Archivos | `FILE_REQUIRED`, `UNEXPECTED_FILE_FIELD`, `INVALID_DOCUMENT_TYPE` (400), `FILE_TOO_LARGE` (413), `INVALID_FILE_TYPE` (415), `FILE_SAVE_FAILED` (500) |
| Mocks | `MOCK_INVALID_QUANTITY`, `MOCK_NEGATIVE_QUANTITY`, `MOCK_QUANTITY_EXCEEDED`, `MOCK_INVALID_ENTITY` (400), `MOCK_MISSING_DEPENDENCIES` (409), `SEEDING_DISABLED` (403), `MOCK_SEED_FAILED` (500, con rollback) |
| Conflictos (409) | `EMAIL_ALREADY_REGISTERED`, `PRODUCT_CODE_TAKEN`, `DUPLICATE_RESOURCE`, `LAST_ADMIN` |
| Límites e infraestructura | `REQUEST_TOO_LARGE` (413), `DATABASE_UNAVAILABLE` (503), `DATABASE_ERROR`, `INTERNAL_ERROR` (500) |

---

## Mocks y datos de prueba

Los datos se generan con faker, usando las constantes del proyecto (roles, estados, prioridades, vehículos) y respetando los modelos y las relaciones:

- Pedido → cliente `USER`.
- Entrega → pedido.
- Entrega → repartidor `COURIER`, solo en los estados que lo requieren.
- Solo los `COURIER` tienen `courierProfile`.
- El total se calcula: Σ `unitPrice` × `quantity`.
- El estado de la entrega es coherente con el del pedido.

```bash
curl "http://localhost:8080/api/mocks/users?qty=5"                         # generar sin guardar
curl "http://localhost:8080/api/mocks/dataset?qty=10"                      # set relacionado, sin guardar
curl -X POST "http://localhost:8080/api/mocks/seed?entity=all&qty=10"      # insertar en MongoDB
curl -X POST http://localhost:8080/api/mocks/seed -H "Content-Type: application/json" -d '{"entity":"users","qty":5}'
curl -X DELETE "http://localhost:8080/api/mocks/seed"                      # borrar solo lo generado
```

- **`qty`:** entero entre 1 y 100, por defecto 10.
- **`entity`:** `users`, `couriers`, `orders`, `deliveries` o `all`.
- **Contraseña:** todos los usuarios generados tienen `coder123`, guardada hasheada.
- **Falla durante la carga:** se revierte el lote completo. Se puede probar con `simulateFailure=true`, solo fuera de producción.

---

## Carga de archivos (Multer)

**Asociación con su entidad:**
- Los **documentos de usuario** (`user.documents[]`) son `ID_CARD` y `PROOF_OF_ADDRESS`, más `DRIVER_LICENSE` y `VEHICLE_REGISTRATION`, que son solo para `COURIER`.
- Los **comprobantes de entrega** (`delivery.proofs[]`) son `DELIVERY_RECEIPT`, `DELIVERY_PHOTO` y `SIGNATURE`.

**Límites:**
- Tipos: **PDF, JPG y PNG**. Se validan el `Content-Type`, la extensión y la firma real del archivo (magic bytes).
- Tamaño: **5 MB** como máximo.
- Cantidad: **un archivo** por petición.

**Qué se guarda dónde:**
- **En el disco**, en carpetas por tipo: `uploads/users/documents`, `uploads/users/licenses` y `uploads/deliveries/proofs`. El nombre lo genera el servidor (`<timestamp>-<hex>.<ext>`).
- **En MongoDB, solo los metadatos:** `originalName`, `fileName`, `path`, `mimeType`, `size`, `documentType` y `uploadedAt`.

**Nunca quedan archivos sueltos:**
1. Multer escribe en `uploads/tmp/`.
2. El service valida el archivo, el tipo de documento y que la entidad exista.
3. Recién ahí mueve el archivo a su carpeta y asocia los metadatos.

Si algo falla, el archivo se borra. Los temporales de una ejecución interrumpida se limpian al arrancar.

```bash
curl -X POST http://localhost:8080/api/users/<UID>/documents -F "document=@./dni.pdf" -F "documentType=ID_CARD"
curl -X POST http://localhost:8080/api/deliveries/<DID>/proofs -F "proof=@./remito.pdf"
curl -OJ http://localhost:8080/api/users/<UID>/documents/<DOC_ID>/file
```

En Swagger (tag **Uploads**), **Try it out** muestra un selector de archivo.

---

## Logging (Winston)

**Logger centralizado.** La configuración está en `src/config/logger.factory.js` y la instancia compartida en `src/config/logger.js`. En `src/` no hay ningún `console.log`.

| Nivel | Uso |
|---|---|
| `fatal` | La app no puede seguir: configuración inválida, sin MongoDB al iniciar, puerto ocupado, excepción no capturada |
| `error` | Errores inesperados (500), fallas de MongoDB, falla en la carga de mocks o de archivos |
| `warning` | Errores esperados (4xx), rollback de un seed, archivo rechazado, entrega sin repartidor, producto sin stock |
| `info` | Arranque, MongoDB conectado, alta, cambio o baja de entidades, cambios de estado, comprobante asociado, seed |
| `http` | Cada petición: método, ruta, status y duración |
| `debug` | Detalle de desarrollo: filtros, parámetros, URI con la contraseña oculta |

| Salida | Qué registra |
|---|---|
| `logs/error.log` | **Solo `error` y `fatal`.** Rota por tamaño: 5 MB por archivo, como máximo 5 archivos. |
| `logs/combined.log` | **Actividad general.** Es un acceso directo al archivo del día, `logs/combined-AAAA-MM-DD.log`. Rota por día: comprime los anteriores y conserva 14 días. |
| Consola | **Solo en desarrollo**, desde `debug` y con colores. En producción y en test solo muestra los `fatal`, para que una falla de arranque siempre se vea. Se puede forzar con `LOG_CONSOLE=true`. |

En producción el nivel por defecto es `info`. Los archivos de `logs/` **no se suben al repo**; solo se versiona `logs/.gitkeep`. En Docker van al volumen `shipnow-logs`. Para verlos:
```bash
docker compose exec api tail -f logs/combined.log
```

`GET /api/loggerTest` (fuera de producción) emite un log de cada nivel y responde en qué salida aparece cada uno.

---

## Performance y producción

- **Listados paginados.** `?page=` y `?limit=`: por defecto 10, máximo 50. Ningún listado devuelve la colección completa; un valor inválido responde `400 INVALID_PAGINATION`.
- **Filtros e índices.** Los listados tienen filtros por estado, prioridad, cliente, pedido, repartidor, rol y categoría, con índices de MongoDB para esos filtros y para el orden por `createdAt`.
- **Consultas.** Se usa `.lean()`, la página y el `countDocuments` se ejecutan en paralelo, y los `populate` traen solo los campos públicos.
- **Payloads chicos.**
  - Los listados no incluyen contraseñas, documentos ni comprobantes.
  - Las respuestas se comprimen con gzip.
  - El body JSON tiene un máximo de 100 kb (`413 REQUEST_TOO_LARGE`).
  - Los mocks generan como máximo 100 registros.
  - No se envía el header `X-Powered-By`.
- **Event Loop.** Todo el acceso a la base y al disco durante las peticiones es asincrónico. Las únicas operaciones sincrónicas se ejecutan una vez, al arrancar.
- **Health check** en `/health` y `/api/health`. Devuelve el estado, el entorno, la versión, el uptime, el timestamp y la conexión a MongoDB, **sin información sensible** y con `Cache-Control: no-store`. Sin MongoDB responde `503`.
- **Validación al iniciar:** si falta una variable o es inválida, la app no arranca.

**Criterio sobre los endpoints internos:**

| Endpoint | Desarrollo y test | Producción | Por qué |
|---|---|---|---|
| Mocks | ✅ | ❌ La ruta no existe (404) | Genera y borra datos de prueba |
| Logger test | ✅ | ❌ La ruta no existe (404) | Solo valida la configuración y genera logs falsos |
| Swagger | ✅ | ✅ Sin Mocks ni Logger | Documenta la API pública y no expone datos. Se puede apagar con `ENABLE_SWAGGER=false`. |

Cómo está aplicado: `env.config.js` calcula `config.features`, `routes/index.js` monta los routers según esas variables y `buildSwaggerSpec` filtra la documentación. Hay protección doble: aunque se fuerce `ENABLE_MOCKS=true` en producción, el seed responde `403 SEEDING_DISABLED`.

---

## Testing

**Herramientas:**
- **Mocha** organiza y ejecuta los tests.
- **Chai** hace las assertions.
- **Supertest** hace las peticiones HTTP contra `src/app.js`, sin levantar el servidor.

```bash
cp .env.test.example .env.test     # MONGODB_URI hacia una base cuyo nombre termine en _test
npm test
```

**Base de datos de prueba independiente:**
- `npm test` corre con `NODE_ENV=test` y carga `.env.test`.
- Por seguridad, los tests **no corren** si la base no termina en `_test`.
- La configuración de Mocha está en `.mocharc.json` y los hooks globales en `tests/setup.js`.

| Archivo | Qué cubre |
|---|---|
| `orders.test.js` | **Flujo principal de un envío:** crear → consultar → modificar → confirmar (crea la entrega) → asignar repartidor → en camino → entregado. También cancelar, eliminar, filtros y todos los errores (datos incompletos, estado inválido, transición inválida, pedido no editable, no encontrado). |
| `deliveries.test.js` | Listado, filtros, detalle y **tracking** por código, sin datos del cliente |
| `users.test.js` | CRUD, roles, perfil de repartidor y errores |
| `uploads.test.js` | Carga de documentos y comprobantes, descarga byte a byte, archivo faltante, tipo no permitido, tamaño excedido, tipo de documento inválido, entidad inexistente; y que no queden archivos sueltos |
| `mocks.test.js` | Generación sin guardar, seed, relaciones, cantidades inválidas, rollback y borrado selectivo |
| `docs.test.js` | Swagger UI, `/api/docs.json` y **coherencia**: los 404 y 400 documentados se comprueban contra la API real |
| `production.test.js` | Health check, criterio de endpoints internos y que la app **no arranque** con variables inválidas |
| `performance.test.js` | Paginación, payloads, gzip y límite del body |
| `logger.test.js` | Niveles, salidas, `error.log` y `combined.log` |
| `products.test.js`, `errors.test.js` | Productos, ruta inexistente, JSON inválido y estructura de error uniforme |

Cada test valida el **status, el formato de la respuesta, el código de error y las propiedades importantes**, no solo que la API "responde".

Los datos se crean dentro de cada test, por la API o con los mocks, con valores únicos. La base `_test` se vacía antes y después de cada grupo, y `uploads/test/` se borra al terminar. La suite **pasa dos veces seguidas sin intervención manual**.

---

## Qué no se sube al repositorio

En `.gitignore`:
- `node_modules/`
- todos los archivos `.env` reales (`.env`, `.env.test`, `.env.production`)
- `logs/*`
- `uploads/*`
- `coverage/`
- `*.log`
- archivos del sistema como `.DS_Store`

Del repo, solo se versionan:
- las plantillas `.env.example`, `.env.test.example` y `.env.production.example`;
- las carpetas vacías `logs/.gitkeep` y `uploads/.gitkeep`.

En `.dockerignore`, además, quedan afuera de la imagen `.git`, `tests` y los archivos de desarrollo.

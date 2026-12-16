// Configuración de Swagger / OpenAPI 3.0. Arma la especificación completa a partir de:
//   - información general (acá),
//   - schemas y parámetros reutilizables (src/docs/components.js),
//   - rutas documentadas por módulo (src/docs/paths/*.docs.js).
// No contiene lógica de rutas: el router de docs solo sirve esta especificación.
import { readFileSync } from 'node:fs'
import { config } from './env.config.js'
import { MOCK_LIMITS } from '../constants/index.js'
import { schemas, parameters } from '../docs/components.js'
import { usersPaths } from '../docs/paths/users.docs.js'
import { productsPaths } from '../docs/paths/products.docs.js'
import { ordersPaths } from '../docs/paths/orders.docs.js'
import { deliveriesPaths } from '../docs/paths/deliveries.docs.js'
import { mocksPaths } from '../docs/paths/mocks.docs.js'
import { loggerPaths } from '../docs/paths/logger.docs.js'
import { healthPaths } from '../docs/paths/health.docs.js'
import { uploadsPaths } from '../docs/paths/uploads.docs.js'

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))

export const SWAGGER_ROUTES = Object.freeze({
  UI: '/api/docs',
  JSON: '/api/docs.json'
})

// Tags de los endpoints internos: si están deshabilitados, no aparecen en la documentación,
// así Swagger siempre refleja las rutas que realmente existen.
const INTERNAL_TAGS = Object.freeze({ mocks: 'Mocks', loggerTest: 'Logger' })

const fullSpec = {
  openapi: '3.0.3',
  info: {
    title: 'ShipNow API',
    version: pkg.version,
    description: [
      'API REST de **ShipNow**, una plataforma de envíos: gestiona usuarios (clientes, repartidores y administradores), productos, pedidos y entregas.',
      '',
      '**Propósito:** proyecto del curso de Backend. Está construida con una arquitectura por capas (Router → Controller → Service → Repository → Model) e incluye mocking de datos, manejo centralizado de errores y logging con Winston.',
      '',
      '**Formato de respuestas**',
      '- Éxito: `{ "status": "success", "payload": ... }`',
      '- Error: `{ "status": "error", "error": { code, message, statusCode, details, path, method, timestamp } }` (ver schema **ErrorResponse**). Los códigos salen del diccionario de errores del proyecto.',
      '',
      `**Autenticación:** esta versión de la API no requiere autenticación.`,
      '',
      '**Endpoints internos:** Mocks y Logger solo existen fuera de producción (ENABLE_MOCKS / ENABLE_LOGGER_TEST). Cuando están deshabilitados no aparecen en esta documentación.',
      '',
      '**Listados paginados:** GET /api/users, /orders, /deliveries y /products aceptan `page` y `limit` (máximo 50).',
      '',
      `Cualquier ruta inexistente responde 404 con código \`ROUTE_NOT_FOUND\`. Los endpoints de mocks aceptan como máximo ${MOCK_LIMITS.MAX_QTY} registros por pedido.`
    ].join('\n'),
    contact: { name: 'Martina Ledesma', url: 'https://github.com/martuledesma/BackendIII' }
  },
  servers: [
    { url: config.publicUrl, description: `Servidor ${config.nodeEnv}` }
  ],
  tags: [
    { name: 'Health', description: 'Estado de la API (para Docker, balanceadores y monitoreo)' },
    { name: 'Users', description: 'Usuarios: clientes (USER), repartidores (COURIER) y administradores (ADMIN)' },
    { name: 'Products', description: 'Catálogo de productos' },
    { name: 'Orders', description: 'Envíos: pedidos de los clientes (CRUD y cambio de estado)' },
    { name: 'Deliveries', description: 'Entregas de los envíos: repartidor, estado y seguimiento (tracking)' },
    { name: 'Uploads', description: 'Carga y descarga de archivos (multipart/form-data): documentos de usuario y comprobantes de entrega' },
    { name: 'Mocks', description: 'Generación de datos falsos (sin guardar) y carga controlada de datos de prueba en MongoDB' },
    { name: 'Logger', description: 'Herramienta interna para validar la configuración de logs. No es una funcionalidad del negocio.' }
  ],
  paths: {
    ...healthPaths,
    ...usersPaths,
    ...productsPaths,
    ...ordersPaths,
    ...deliveriesPaths,
    ...uploadsPaths,
    ...mocksPaths,
    ...loggerPaths
  },
  components: { schemas, parameters }
}

// Arma la especificación según los endpoints internos habilitados (config.features).
export const buildSwaggerSpec = (features = config.features) => {
  const hiddenTags = Object.entries(INTERNAL_TAGS)
    .filter(([feature]) => !features[feature])
    .map(([, tag]) => tag)

  const paths = Object.fromEntries(
    Object.entries(fullSpec.paths).filter(([, item]) =>
      !Object.entries(item).some(([method, op]) => method !== 'parameters' && op.tags?.some((t) => hiddenTags.includes(t)))
    )
  )

  return Object.freeze({
    ...fullSpec,
    tags: fullSpec.tags.filter((tag) => !hiddenTags.includes(tag.name)),
    paths
  })
}

export const swaggerSpec = buildSwaggerSpec()

export const swaggerUiOptions = Object.freeze({
  customSiteTitle: 'ShipNow API · Documentación',
  swaggerOptions: {
    docExpansion: 'none', // tags colapsados al abrir
    tryItOutEnabled: true,
    displayRequestDuration: true
  }
})

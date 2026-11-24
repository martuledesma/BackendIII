// Configuración de la aplicación Express (sin levantar el servidor).
// Separarlo de server.js permite testear la app con Supertest sin abrir un puerto.
import express from 'express'
import compression from 'compression'
import { config } from './config/index.js'
import { REQUEST_LIMITS } from './constants/index.js'
import { createApiRouter } from './routes/index.js'
import healthRouter from './routes/health.router.js'
import { httpLogger } from './middlewares/http-logger.middleware.js'
import { notFoundHandler, errorHandler } from './middlewares/error.middleware.js'

/**
 * Crea la app. `features` define qué endpoints internos se montan (por defecto, según el entorno).
 * Los tests la usan con otros valores para comprobar el comportamiento de producción.
 */
export const createApp = (features = config.features) => {
  const app = express()

  app.disable('x-powered-by') // no anunciar la tecnología del servidor
  app.use(httpLogger)
  app.use(compression()) // gzip de las respuestas grandes (listados, Swagger)
  app.use(express.json({ limit: REQUEST_LIMITS.JSON_BODY })) // body JSON con tamaño máximo

  app.use('/health', healthRouter) // también en /api/health
  app.use('/api', createApiRouter(features))

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}

export default createApp()

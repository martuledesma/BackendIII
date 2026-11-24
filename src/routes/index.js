import { Router } from 'express'
import { config } from '../config/index.js'
import { buildSwaggerSpec } from '../config/swagger.config.js'
import healthRouter from './health.router.js'
import productsRouter from './products.router.js'
import usersRouter from './users.router.js'
import ordersRouter from './orders.router.js'
import deliveriesRouter from './deliveries.router.js'
import mocksRouter from './mocks.router.js'
import loggerRouter from './logger.router.js'
import { createDocsRouter } from './docs.router.js'

// Criterio para los endpoints internos (config.features, ver env.config.js):
// - mocks y loggerTest: solo se montan fuera de producción. En producción esas rutas no existen (404).
// - Swagger: habilitado en todos los entornos por defecto; se puede apagar con ENABLE_SWAGGER=false.
export const createApiRouter = (features = config.features) => {
  const router = Router()

  router.use('/health', healthRouter)
  if (features.swagger) router.use(createDocsRouter(buildSwaggerSpec(features))) // /api/docs y /api/docs.json

  router.use('/products', productsRouter)
  router.use('/users', usersRouter)
  router.use('/orders', ordersRouter)
  router.use('/deliveries', deliveriesRouter)

  if (features.mocks) router.use('/mocks', mocksRouter)
  if (features.loggerTest) router.use('/loggerTest', loggerRouter)

  return router
}

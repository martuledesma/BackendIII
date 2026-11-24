// Sirve la documentación. La especificación y las opciones viven en config/swagger.config.js.
import { Router } from 'express'
import swaggerUi from 'swagger-ui-express'
import { swaggerUiOptions } from '../config/swagger.config.js'

export const createDocsRouter = (spec) => {
  const router = Router()

  // Especificación OpenAPI en JSON (útil para importarla en Postman o Insomnia).
  router.get('/docs.json', (req, res) => res.json(spec))

  // Swagger UI interactivo.
  router.use('/docs', swaggerUi.serve, swaggerUi.setup(spec, swaggerUiOptions))

  return router
}

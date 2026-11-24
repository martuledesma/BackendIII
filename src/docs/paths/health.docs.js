import { successResponse, schemaRef, errorResponses } from '../helpers.js'

export const healthPaths = {
  '/api/health': {
    get: {
      tags: ['Health'],
      summary: 'Health check',
      description: [
        'Estado de la API: `status`, `environment`, `version`, `uptime` (segundos), `timestamp` y estado de la conexión a MongoDB.',
        'No expone información sensible (ni la URI de la base, ni variables de entorno, ni datos de usuarios).',
        '',
        'También disponible en `/health` (lo usa el HEALTHCHECK del contenedor Docker). Si no hay conexión con MongoDB responde **503**.'
      ].join('\n'),
      responses: {
        200: successResponse('La API está operativa', schemaRef('Health')),
        ...errorResponses({ path: '/api/health', method: 'GET' }, 'DATABASE_UNAVAILABLE')
      }
    }
  }
}

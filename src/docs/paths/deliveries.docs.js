import { DELIVERY_STATUS } from '../../constants/index.js'
import { errorResponses, successResponse, schemaRef, paramRef, paginatedOf, SERVER_ERRORS } from '../helpers.js'

const TAG = 'Deliveries'
const BASE = '/api/deliveries'
const BY_ID = '/api/deliveries/{did}'

export const deliveriesPaths = {
  [BASE]: {
    get: {
      tags: [TAG],
      summary: 'Listar entregas',
      description: 'Devuelve las entregas con el pedido y el repartidor (populate). Por ahora las entregas se crean con el módulo de mocks.',
      parameters: [
        { name: 'status', in: 'query', required: false, description: 'Filtra por estado de la entrega', schema: { type: 'string', enum: Object.values(DELIVERY_STATUS) } },
        { name: 'order', in: 'query', required: false, description: 'Filtra por pedido (id)', schema: { type: 'string', example: '6739f1c2a8b4e5d6f7a8b9c0' } },
        { name: 'courier', in: 'query', required: false, description: 'Filtra por repartidor (id)', schema: { type: 'string', example: '6739f1c2a8b4e5d6f7a8b9c0' } },
        paramRef('Page'), paramRef('Limit')
      ],
      responses: {
        200: successResponse('Página de entregas (sin los comprobantes, que se consultan en /proofs)', paginatedOf('Delivery')),
        ...errorResponses({ path: `${BASE}?status=X`, method: 'GET' }, 'INVALID_STATUS', 'INVALID_ID', 'INVALID_PAGINATION', 'INVALID_QUERY_PARAM', ...SERVER_ERRORS)
      }
    }
  },
  '/api/deliveries/tracking/{trackingCode}': {
    get: {
      tags: [TAG],
      summary: 'Seguimiento de un envío (tracking)',
      description: 'Consulta pública por código de seguimiento. Devuelve el estado de la entrega y del pedido, la fecha estimada y el nombre y vehículo del repartidor. No expone datos del cliente (nombre, email ni dirección) ni ids internos. El código no distingue mayúsculas.',
      parameters: [{
        name: 'trackingCode', in: 'path', required: true, description: 'Código de seguimiento (SN- + 10 letras o números)',
        schema: { type: 'string', pattern: '^SN-[A-Z0-9]{10}$', example: 'SN-5X1PBU00IZ' }
      }],
      responses: {
        200: successResponse('Estado del envío', schemaRef('TrackingInfo')),
        ...errorResponses({ path: '/api/deliveries/tracking/SN-0000000000', method: 'GET' }, 'INVALID_TRACKING_CODE', 'TRACKING_NOT_FOUND', ...SERVER_ERRORS)
      }
    }
  },
  [BY_ID]: {
    parameters: [paramRef('DeliveryId')],
    get: {
      tags: [TAG],
      summary: 'Obtener una entrega',
      responses: {
        200: successResponse('Entrega encontrada', schemaRef('Delivery')),
        ...errorResponses({ path: '/api/deliveries/6739f1c2a8b4e5d6f7a8b9c0', method: 'GET' }, 'INVALID_ID', 'DELIVERY_NOT_FOUND', ...SERVER_ERRORS)
      }
    }
  }
}

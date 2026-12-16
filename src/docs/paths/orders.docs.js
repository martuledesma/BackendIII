import { ORDER_STATUS, ORDER_PRIORITY, USER_ROLES, DELIVERY_STATUS } from '../../constants/index.js'
import { errorResponses, successResponse, schemaRef, paramRef, paginatedOf, jsonBody, SERVER_ERRORS } from '../helpers.js'

const TAG = 'Orders'
const BASE = '/api/orders'
const BY_ID = '/api/orders/{oid}'

export const ordersPaths = {
  [BASE]: {
    get: {
      tags: [TAG],
      summary: 'Listar pedidos',
      description: 'Devuelve los pedidos con los datos públicos del cliente (populate), del más nuevo al más viejo.',
      parameters: [
        { name: 'status', in: 'query', required: false, description: 'Filtra por estado del pedido', schema: { type: 'string', enum: Object.values(ORDER_STATUS) } },
        { name: 'priority', in: 'query', required: false, description: 'Filtra por prioridad', schema: { type: 'string', enum: Object.values(ORDER_PRIORITY) } },
        { name: 'user', in: 'query', required: false, description: 'Filtra por cliente (id del usuario)', schema: { type: 'string', example: '6739f1c2a8b4e5d6f7a8b9c0' } },
        paramRef('Page'), paramRef('Limit')
      ],
      responses: {
        200: successResponse('Página de pedidos', paginatedOf('Order')),
        ...errorResponses({ path: `${BASE}?status=PERDIDO`, method: 'GET' }, 'INVALID_STATUS', 'INVALID_PRIORITY', 'INVALID_ID', 'INVALID_PAGINATION', 'INVALID_QUERY_PARAM', ...SERVER_ERRORS)
      }
    },
    post: {
      tags: [TAG],
      summary: 'Crear pedido',
      description: `El cliente (user) debe existir y tener rol ${USER_ROLES.USER}. El pedido se crea en estado ${ORDER_STATUS.PENDING} y el total se calcula como la suma de unitPrice × quantity. Queda registrado en el log (info; warning si la prioridad es ${ORDER_PRIORITY.URGENT}).`,
      requestBody: jsonBody('OrderCreateInput', {
        user: '6739f1c2a8b4e5d6f7a8b9c0',
        priority: ORDER_PRIORITY.HIGH,
        items: [{ title: 'Caja chica', unitPrice: 1500, quantity: 2 }],
        shippingAddress: { street: 'San Martín 100', city: 'San Miguel de Tucumán', province: 'Tucumán', zipCode: '4000' }
      }),
      responses: {
        201: successResponse('Pedido creado', schemaRef('Order')),
        ...errorResponses({ path: BASE, method: 'POST' },
          'MISSING_FIELDS', 'INVALID_ID', 'INVALID_FIELD', 'INVALID_PRIORITY', 'INVALID_JSON', 'USER_NOT_FOUND', ...SERVER_ERRORS)
      }
    }
  },
  [BY_ID]: {
    parameters: [paramRef('OrderId')],
    get: {
      tags: [TAG],
      summary: 'Obtener un pedido',
      responses: {
        200: successResponse('Pedido encontrado', schemaRef('Order')),
        ...errorResponses({ path: '/api/orders/6739f1c2a8b4e5d6f7a8b9c0', method: 'GET' }, 'INVALID_ID', 'ORDER_NOT_FOUND', ...SERVER_ERRORS)
      }
    },
    put: {
      tags: [TAG],
      summary: 'Modificar un pedido',
      description: `Modifica items, shippingAddress o priority (el resto de los campos se ignora). Solo mientras el pedido está **${ORDER_STATUS.PENDING}**; el total se recalcula. Después de confirmado, el pedido cambia únicamente por estados.`,
      requestBody: jsonBody('OrderUpdateInput', { priority: ORDER_PRIORITY.URGENT, items: [{ title: 'Caja grande', unitPrice: 3000, quantity: 1 }] }),
      responses: {
        200: successResponse('Pedido actualizado', schemaRef('Order')),
        ...errorResponses({ path: '/api/orders/6739f1c2a8b4e5d6f7a8b9c0', method: 'PUT' },
          'INVALID_ID', 'NO_UPDATABLE_FIELDS', 'INVALID_FIELD', 'MISSING_FIELDS', 'INVALID_PRIORITY', 'INVALID_JSON',
          'ORDER_NOT_FOUND', 'ORDER_NOT_EDITABLE', ...SERVER_ERRORS)
      }
    },
    delete: {
      tags: [TAG],
      summary: 'Eliminar un pedido',
      description: `Elimina un pedido **${ORDER_STATUS.PENDING}** (todavía no tiene entrega). Un pedido confirmado se cancela con PATCH /api/orders/{oid}/status y status ${ORDER_STATUS.CANCELLED}.`,
      responses: {
        204: { description: 'Pedido eliminado (sin contenido)' },
        ...errorResponses({ path: '/api/orders/6739f1c2a8b4e5d6f7a8b9c0', method: 'DELETE' }, 'INVALID_ID', 'ORDER_NOT_FOUND', 'ORDER_NOT_EDITABLE', ...SERVER_ERRORS)
      }
    }
  },
  '/api/orders/{oid}/status': {
    parameters: [paramRef('OrderId')],
    patch: {
      tags: [TAG],
      summary: 'Actualizar el estado de un pedido',
      description: [
        'Cambia el estado respetando las transiciones permitidas y actualiza la entrega asociada:',
        `- **${ORDER_STATUS.PENDING} → ${ORDER_STATUS.CONFIRMED}**: se crea la entrega en ${DELIVERY_STATUS.UNASSIGNED} (sin repartidor).`,
        `- **${ORDER_STATUS.CONFIRMED} → ${ORDER_STATUS.IN_TRANSIT}**: solo si la entrega ya tiene repartidor; la entrega pasa a ${DELIVERY_STATUS.IN_TRANSIT}.`,
        `- **${ORDER_STATUS.IN_TRANSIT} → ${ORDER_STATUS.DELIVERED}**: la entrega pasa a ${DELIVERY_STATUS.DELIVERED} con deliveredAt.`,
        `- **→ ${ORDER_STATUS.CANCELLED}** (desde ${ORDER_STATUS.PENDING} o ${ORDER_STATUS.CONFIRMED}): si tenía entrega, pasa a ${DELIVERY_STATUS.FAILED}.`,
        '',
        `${ORDER_STATUS.DELIVERED} y ${ORDER_STATUS.CANCELLED} son estados finales.`
      ].join('\n'),
      requestBody: jsonBody('OrderStatusUpdateInput', { status: ORDER_STATUS.CONFIRMED }),
      responses: {
        200: successResponse('Estado actualizado', schemaRef('Order')),
        ...errorResponses({ path: '/api/orders/6739f1c2a8b4e5d6f7a8b9c0/status', method: 'PATCH' },
          'MISSING_FIELDS', 'INVALID_STATUS', 'INVALID_ID', 'INVALID_JSON', 'ORDER_NOT_FOUND',
          'INVALID_STATUS_TRANSITION', 'COURIER_NOT_ASSIGNED', ...SERVER_ERRORS)
      }
    }
  }
}

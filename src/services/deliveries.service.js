// Lógica de negocio de entregas (lectura). No conoce Express ni Mongoose.
import { deliveriesRepository } from '../repositories/deliveries.repository.js'
import { DELIVERY_STATUS } from '../constants/index.js'
import {
  InvalidIdError,
  InvalidStatusError,
  InvalidQueryParamError,
  DeliveryNotFoundError
} from '../errors/index.js'
import { isValidObjectId, findUnknownParams } from '../utils/validators.js'
import { parsePagination, buildPage, PAGINATION_PARAMS } from '../utils/pagination.js'

const ENTITY = 'entrega'
const VALID_STATUSES = Object.values(DELIVERY_STATUS)
const LIST_QUERY_PARAMS = ['status', 'order', 'courier', ...PAGINATION_PARAMS]

export const deliveriesService = {
  getDeliveries: async (query = {}) => {
    const unknown = findUnknownParams(query, LIST_QUERY_PARAMS)
    if (unknown.length) throw new InvalidQueryParamError(unknown, LIST_QUERY_PARAMS)

    const { status, order, courier } = query
    if (status !== undefined && !VALID_STATUSES.includes(status)) {
      throw new InvalidStatusError(ENTITY, status, VALID_STATUSES)
    }
    if (order !== undefined && !isValidObjectId(order)) throw new InvalidIdError('pedido', order)
    if (courier !== undefined && !isValidObjectId(courier)) throw new InvalidIdError('repartidor', courier)

    const filters = {}
    if (status) filters.status = status
    if (order) filters.order = order
    if (courier) filters.courier = courier
    const pagination = parsePagination(query)
    return buildPage(await deliveriesRepository.getAll(filters, pagination), pagination)
  },

  getDeliveryById: async (id) => {
    if (!isValidObjectId(id)) throw new InvalidIdError(ENTITY, id)
    const delivery = await deliveriesRepository.getById(id)
    if (!delivery) throw new DeliveryNotFoundError(id)
    return delivery
  }
}

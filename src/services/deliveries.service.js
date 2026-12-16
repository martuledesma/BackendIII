// Lógica de negocio de entregas (lectura). No conoce Express ni Mongoose.
import { deliveriesRepository } from '../repositories/deliveries.repository.js'
import { DELIVERY_STATUS, DELIVERY_DEFAULTS } from '../constants/index.js'
import {
  InvalidIdError,
  InvalidTrackingCodeError,
  TrackingNotFoundError,
  InvalidStatusError,
  InvalidQueryParamError,
  DeliveryNotFoundError
} from '../errors/index.js'
import { isValidObjectId, findUnknownParams } from '../utils/validators.js'
import { parsePagination, buildPage, PAGINATION_PARAMS } from '../utils/pagination.js'

const ENTITY = 'entrega'
const VALID_STATUSES = Object.values(DELIVERY_STATUS)
const LIST_QUERY_PARAMS = ['status', 'order', 'courier', ...PAGINATION_PARAMS]

// SN- + 10 letras mayúsculas o números (ver utils/tracking-code.js).
const TRACKING_CODE_REGEX = new RegExp(`^${DELIVERY_DEFAULTS.TRACKING_PREFIX}[A-Z0-9]{${DELIVERY_DEFAULTS.TRACKING_LENGTH}}$`)

export const deliveriesService = {
  // Seguimiento público de un envío. Devuelve solo lo necesario para seguirlo:
  // nada de datos del cliente, dirección, email ni ids internos.
  trackDelivery: async (rawCode) => {
    const trackingCode = String(rawCode).toUpperCase()
    if (!TRACKING_CODE_REGEX.test(trackingCode)) throw new InvalidTrackingCodeError(rawCode, TRACKING_CODE_REGEX.source)

    const delivery = await deliveriesRepository.getByTrackingCode(trackingCode)
    if (!delivery) throw new TrackingNotFoundError(trackingCode)

    return {
      trackingCode: delivery.trackingCode,
      status: delivery.status,
      orderStatus: delivery.order?.status ?? null,
      priority: delivery.order?.priority ?? null,
      estimatedDeliveryDate: delivery.estimatedDeliveryDate,
      deliveredAt: delivery.deliveredAt,
      courier: delivery.courier
        ? { firstName: delivery.courier.firstName, vehicle: delivery.courier.courierProfile?.vehicle ?? null }
        : null,
      lastUpdate: delivery.updatedAt
    }
  },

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

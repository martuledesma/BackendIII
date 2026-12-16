// Único lugar que conoce Mongoose para entregas.
// Encapsula el populate del pedido y del repartidor (solo datos públicos).
import mongoose from 'mongoose'
import DeliveryModel from '../models/delivery.model.js'

const ORDER_FIELDS = 'user status priority total'
const COURIER_FIELDS = 'firstName lastName email role courierProfile'

const isValidId = (id) => mongoose.isValidObjectId(id)

export const deliveriesRepository = {
  // Listado paginado. Sin los comprobantes (se consultan con GET /api/deliveries/:did/proofs).
  getAll: async (filters = {}, { skip, limit }) => {
    const [items, total] = await Promise.all([
      DeliveryModel.find(filters)
        .select('-proofs')
        .populate('order', ORDER_FIELDS)
        .populate('courier', COURIER_FIELDS)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      DeliveryModel.countDocuments(filters)
    ])
    return { items, total }
  },

  getById: async (id) => {
    if (!isValidId(id)) return null
    return DeliveryModel
      .findById(id)
      .populate('order', ORDER_FIELDS)
      .populate('courier', COURIER_FIELDS)
      .lean()
  },

  // Para el seguimiento público: solo estado del pedido y nombre y vehículo del repartidor.
  getByTrackingCode: async (trackingCode) => {
    return DeliveryModel
      .findOne({ trackingCode })
      .select('trackingCode status estimatedDeliveryDate deliveredAt order courier updatedAt')
      .populate('order', 'status priority')
      .populate('courier', 'firstName courierProfile.vehicle')
      .lean()
  },

  // Sin populate: lo usa la lógica de negocio para leer el estado y el repartidor.
  getByOrderId: async (orderId) => {
    if (!isValidId(orderId)) return null
    return DeliveryModel.findOne({ order: orderId }).lean()
  },

  create: async (deliveryData) => {
    const created = await DeliveryModel.create(deliveryData)
    return deliveriesRepository.getById(created._id)
  },

  update: async (id, changes) => {
    if (!isValidId(id)) return null
    return DeliveryModel
      .findByIdAndUpdate(id, changes, { new: true, runValidators: true })
      .populate('order', ORDER_FIELDS)
      .populate('courier', COURIER_FIELDS)
      .lean()
  },

  // Asocia los metadatos de un comprobante a la entrega y devuelve la entrega actualizada.
  addProof: async (id, metadata) => {
    if (!isValidId(id)) return null
    return DeliveryModel
      .findByIdAndUpdate(id, { $push: { proofs: metadata } }, { new: true, runValidators: true })
      .populate('order', ORDER_FIELDS)
      .populate('courier', COURIER_FIELDS)
      .lean()
  },

  insertMany: async (deliveries) => {
    const inserted = await DeliveryModel.insertMany(deliveries, { ordered: false })
    return inserted.length
  },

  deleteMocks: async () => {
    const { deletedCount } = await DeliveryModel.deleteMany({ isMock: true })
    return deletedCount
  },

  // Rollback de un lote de mocks: borra solo los documentos con esos _id y marcados como mock.
  deleteByIds: async (ids) => {
    const { deletedCount } = await DeliveryModel.deleteMany({ _id: { $in: ids }, isMock: true })
    return deletedCount
  }
}

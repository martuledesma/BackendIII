// Único lugar que conoce Mongoose para pedidos.
// Encapsula el populate del cliente (solo datos públicos) y el orden por defecto.
import mongoose from 'mongoose'
import OrderModel from '../models/order.model.js'

const USER_PUBLIC_FIELDS = 'firstName lastName email role'

const isValidId = (id) => mongoose.isValidObjectId(id)

export const ordersRepository = {
  // Listado paginado: devuelve una página de documentos y el total que cumple el filtro.
  getAll: async (filters = {}, { skip, limit }) => {
    const [items, total] = await Promise.all([
      OrderModel.find(filters).populate('user', USER_PUBLIC_FIELDS).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
      OrderModel.countDocuments(filters)
    ])
    return { items, total }
  },

  getById: async (id) => {
    if (!isValidId(id)) return null
    return OrderModel
      .findById(id)
      .populate('user', USER_PUBLIC_FIELDS)
      .lean()
  },

  create: async (orderData) => {
    const created = await OrderModel.create(orderData)
    return ordersRepository.getById(created._id)
  },

  update: async (id, changes) => {
    if (!isValidId(id)) return null
    return OrderModel
      .findByIdAndUpdate(id, changes, { new: true, runValidators: true })
      .populate('user', USER_PUBLIC_FIELDS)
      .lean()
  },

  // Borrado físico: solo lo usa el service para pedidos PENDING (todavía sin entrega asociada).
  deleteById: async (id) => {
    if (!isValidId(id)) return false
    const { deletedCount } = await OrderModel.deleteOne({ _id: id })
    return deletedCount === 1
  },

  updateStatus: async (id, status) => {
    if (!isValidId(id)) return null
    return OrderModel
      .findByIdAndUpdate(id, { status }, { new: true, runValidators: true })
      .populate('user', USER_PUBLIC_FIELDS)
      .lean()
  },

  insertMany: async (orders) => {
    const inserted = await OrderModel.insertMany(orders, { ordered: false })
    return inserted.length
  },

  deleteMocks: async () => {
    const { deletedCount } = await OrderModel.deleteMany({ isMock: true })
    return deletedCount
  },

  // Rollback de un lote de mocks: borra solo los documentos con esos _id y marcados como mock.
  deleteByIds: async (ids) => {
    const { deletedCount } = await OrderModel.deleteMany({ _id: { $in: ids }, isMock: true })
    return deletedCount
  }
}

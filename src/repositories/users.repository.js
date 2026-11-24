// Único lugar que conoce Mongoose para usuarios.
// La proyección pública nunca expone la contraseña; solo getByEmailWithPassword la incluye
// (pensado para un futuro login).
import mongoose from 'mongoose'
import UserModel from '../models/user.model.js'

const BASE_FILTER = Object.freeze({ isDeleted: false })
const PUBLIC_PROJECTION = '-password -isDeleted'
// En los listados tampoco van los documentos subidos: se consultan con GET /api/users/:uid/documents.
const LIST_PROJECTION = '-password -isDeleted -documents'

const isValidId = (id) => mongoose.isValidObjectId(id)

export const usersRepository = {
  // Listado paginado: devuelve una página de documentos y el total que cumple el filtro.
  getAll: async (filters = {}, { skip, limit }) => {
    const query = { ...filters, ...BASE_FILTER }
    const [items, total] = await Promise.all([
      UserModel.find(query).select(LIST_PROJECTION).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
      UserModel.countDocuments(query)
    ])
    return { items, total }
  },

  getById: async (id) => {
    if (!isValidId(id)) return null
    return UserModel
      .findOne({ _id: id, ...BASE_FILTER })
      .select(PUBLIC_PROJECTION)
      .lean()
  },

  getByEmail: async (email) => {
    return UserModel
      .findOne({ email: email.toLowerCase(), ...BASE_FILTER })
      .select(PUBLIC_PROJECTION)
      .lean()
  },

  getByEmailWithPassword: async (email) => {
    return UserModel
      .findOne({ email: email.toLowerCase(), ...BASE_FILTER })
      .lean()
  },

  create: async (userData) => {
    const created = await UserModel.create(userData)
    return usersRepository.getById(created._id)
  },

  update: async (id, changes) => {
    if (!isValidId(id)) return null
    return UserModel
      .findOneAndUpdate({ _id: id, ...BASE_FILTER }, changes, { new: true, runValidators: true })
      .select(PUBLIC_PROJECTION)
      .lean()
  },

  softDelete: async (id) => {
    if (!isValidId(id)) return null
    return UserModel
      .findOneAndUpdate({ _id: id, ...BASE_FILTER }, { isDeleted: true }, { new: true })
      .select(PUBLIC_PROJECTION)
      .lean()
  },

  // Asocia los metadatos de un archivo al usuario y devuelve el usuario actualizado.
  addDocument: async (id, metadata) => {
    if (!isValidId(id)) return null
    return UserModel
      .findOneAndUpdate({ _id: id, ...BASE_FILTER }, { $push: { documents: metadata } }, { new: true, runValidators: true })
      .select(PUBLIC_PROJECTION)
      .lean()
  },

  // Solo los _id: lo usa el seeding para relacionar pedidos con clientes y repartidores.
  getIdsByRole: async (role) => {
    const docs = await UserModel.find({ role, ...BASE_FILTER }).select('_id').lean()
    return docs.map((doc) => doc._id)
  },

  // Inserción masiva (carga de datos de prueba). ordered:false sigue aunque falle un documento.
  insertMany: async (users) => {
    const inserted = await UserModel.insertMany(users, { ordered: false })
    return inserted.length
  },

  // Borra físicamente solo los documentos generados por el módulo de mocks.
  deleteMocks: async () => {
    const { deletedCount } = await UserModel.deleteMany({ isMock: true })
    return deletedCount
  },

  // Rollback de un lote de mocks: borra solo los documentos con esos _id y marcados como mock.
  deleteByIds: async (ids) => {
    const { deletedCount } = await UserModel.deleteMany({ _id: { $in: ids }, isMock: true })
    return deletedCount
  }
}

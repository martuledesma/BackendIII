// Paginación de los listados: valida page/limit y arma la respuesta paginada.
// Ningún listado devuelve la colección completa: como máximo PAGINATION.MAX_LIMIT documentos por página.
import { PAGINATION } from '../constants/index.js'
import { InvalidPaginationError } from '../errors/index.js'

export const PAGINATION_PARAMS = Object.freeze(['page', 'limit'])

const parseInteger = (field, raw, defaultValue, { min, max }) => {
  if (raw === undefined) return defaultValue
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) throw new InvalidPaginationError(field, raw, { min, max })
  const value = Number(raw)
  if (value < min || (max && value > max)) throw new InvalidPaginationError(field, raw, { min, max })
  return value
}

// { page, limit, skip } a partir de la query. Rechaza texto, negativos, cero, repetidos y límites excesivos.
export const parsePagination = (query = {}) => {
  const page = parseInteger('page', query.page, PAGINATION.DEFAULT_PAGE, { min: 1 })
  const limit = parseInteger('limit', query.limit, PAGINATION.DEFAULT_LIMIT, { min: 1, max: PAGINATION.MAX_LIMIT })
  return { page, limit, skip: (page - 1) * limit }
}

// Respuesta estándar de un listado paginado.
export const buildPage = ({ items, total }, { page, limit }) => {
  const totalPages = Math.max(1, Math.ceil(total / limit))
  return {
    items,
    pagination: {
      page,
      limit,
      totalItems: total,
      totalPages,
      hasPrevPage: page > 1,
      hasNextPage: page < totalPages
    }
  }
}

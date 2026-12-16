// Errores personalizados del dominio de ShipNow.
// Todos heredan de AppError y se construyen a partir de una entrada del diccionario (ERRORS).
// Los lanzan principalmente los services; el middleware global los transforma en la respuesta HTTP.
import { ERRORS } from './errors.dictionary.js'

// ---------- Base ----------

export class AppError extends Error {
  /**
   * @param {{code: string, statusCode: number, message: string}} definition entrada de ERRORS
   * @param {{message?: string, details?: object|null, cause?: unknown}} [options]
   */
  constructor (definition = ERRORS.INTERNAL_ERROR, { message, details = null, cause } = {}) {
    super(message ?? definition.message, cause ? { cause } : undefined)
    this.name = this.constructor.name
    this.code = definition.code
    this.statusCode = definition.statusCode
    this.details = details
    // Operacional = error esperado del dominio (no un bug). El middleware no lo loguea como fallo.
    this.isOperational = true
  }
}

// ---------- Categorías ----------

export class ValidationError extends AppError {
  constructor (definition = ERRORS.VALIDATION_ERROR, options) { super(definition, options) }
}

export class NotFoundError extends AppError {}
export class ConflictError extends AppError {}
export class ForbiddenError extends AppError {}

export class MockError extends AppError {
  constructor (definition, options) {
    super(definition, options)
    // Las fallas de generación/carga son errores del servidor, no del cliente.
    this.isOperational = definition.statusCode < 500
  }
}

// ---------- Validación ----------

export class MissingFieldsError extends ValidationError {
  constructor (fields) {
    super(ERRORS.MISSING_FIELDS, { message: `Faltan campos obligatorios: ${fields.join(', ')}`, details: { fields } })
  }
}

export class InvalidFieldError extends ValidationError {
  constructor (field, reason, value) {
    super(ERRORS.INVALID_FIELD, { message: `El campo "${field}" es inválido: ${reason}`, details: { field, value } })
  }
}

export class NoUpdatableFieldsError extends ValidationError {
  constructor (allowed) {
    super(ERRORS.NO_UPDATABLE_FIELDS, {
      message: `No hay campos válidos para actualizar. Permitidos: ${allowed.join(', ')}`,
      details: { allowed }
    })
  }
}

export class InvalidIdError extends ValidationError {
  constructor (entity, id) {
    super(ERRORS.INVALID_ID, { message: `El id de ${entity} "${id}" no tiene un formato válido`, details: { entity, id } })
  }
}

export class InvalidJsonError extends ValidationError {
  constructor () { super(ERRORS.INVALID_JSON) }
}

export class InvalidQueryParamError extends ValidationError {
  constructor (params, allowed) {
    super(ERRORS.INVALID_QUERY_PARAM, {
      message: `Parámetros no permitidos: ${params.join(', ')}. Permitidos: ${allowed.length ? allowed.join(', ') : 'ninguno'}`,
      details: { params, allowed }
    })
  }
}

export class InvalidPaginationError extends ValidationError {
  constructor (field, value, { min, max }) {
    super(ERRORS.INVALID_PAGINATION, {
      message: `"${field}" debe ser un entero${max ? ` entre ${min} y ${max}` : ` mayor o igual a ${min}`} (se recibió "${value}")`,
      details: { field, value, min, max: max ?? null }
    })
  }
}

export class RequestTooLargeError extends AppError {
  constructor (limit) {
    super(ERRORS.REQUEST_TOO_LARGE, {
      message: `El cuerpo JSON supera el tamaño máximo de ${limit}`,
      details: { limit }
    })
  }
}

export class InvalidRoleError extends ValidationError {
  constructor (value, allowed) {
    super(ERRORS.INVALID_ROLE, {
      message: `Rol inválido "${value}". Valores permitidos: ${allowed.join(', ')}`,
      details: { value, allowed }
    })
  }
}

export class InvalidStatusError extends ValidationError {
  constructor (entity, value, allowed) {
    super(ERRORS.INVALID_STATUS, {
      message: `Estado de ${entity} inválido "${value}". Valores permitidos: ${allowed.join(', ')}`,
      details: { entity, value, allowed }
    })
  }
}

export class InvalidPriorityError extends ValidationError {
  constructor (value, allowed) {
    super(ERRORS.INVALID_PRIORITY, {
      message: `Prioridad inválida "${value}". Valores permitidos: ${allowed.join(', ')}`,
      details: { value, allowed }
    })
  }
}

export class CourierProfileRequiredError extends ValidationError {
  constructor (allowedVehicles) {
    super(ERRORS.COURIER_PROFILE_REQUIRED, {
      message: `Un repartidor necesita courierProfile.vehicle con uno de: ${allowedVehicles.join(', ')}`,
      details: { allowedVehicles }
    })
  }
}

// ---------- No encontrado ----------

export class RouteNotFoundError extends NotFoundError {
  constructor (method, path) {
    super(ERRORS.ROUTE_NOT_FOUND, { message: `Ruta no encontrada: ${method} ${path}`, details: { method, path } })
  }
}

export class ProductNotFoundError extends NotFoundError {
  constructor (id) { super(ERRORS.PRODUCT_NOT_FOUND, { message: `No existe un producto con id ${id}`, details: { id } }) }
}

export class UserNotFoundError extends NotFoundError {
  constructor (id) { super(ERRORS.USER_NOT_FOUND, { message: `No existe un usuario con id ${id}`, details: { id } }) }
}

export class OrderNotFoundError extends NotFoundError {
  constructor (id) { super(ERRORS.ORDER_NOT_FOUND, { message: `No existe un pedido con id ${id}`, details: { id } }) }
}

export class InvalidTrackingCodeError extends ValidationError {
  constructor (code, pattern) {
    super(ERRORS.INVALID_TRACKING_CODE, {
      message: `El código de seguimiento "${code}" no tiene un formato válido (ej. SN-AB12CD34EF)`,
      details: { trackingCode: code, pattern }
    })
  }
}

export class TrackingNotFoundError extends NotFoundError {
  constructor (code) {
    super(ERRORS.TRACKING_NOT_FOUND, { message: `No existe un envío con el código ${code}`, details: { trackingCode: code } })
  }
}

export class DeliveryNotFoundError extends NotFoundError {
  constructor (id) { super(ERRORS.DELIVERY_NOT_FOUND, { message: `No existe una entrega con id ${id}`, details: { id } }) }
}

// ---------- Conflictos ----------

export class DuplicateResourceError extends ConflictError {
  constructor (fields = []) {
    super(ERRORS.DUPLICATE_RESOURCE, {
      message: fields.length
        ? `Ya existe un registro con el mismo valor en: ${fields.join(', ')}`
        : ERRORS.DUPLICATE_RESOURCE.message,
      details: { fields }
    })
  }
}

export class EmailAlreadyRegisteredError extends ConflictError {
  constructor (email) { super(ERRORS.EMAIL_ALREADY_REGISTERED, { message: `El email ${email} ya está registrado`, details: { email } }) }
}

export class ProductCodeTakenError extends ConflictError {
  constructor (code) { super(ERRORS.PRODUCT_CODE_TAKEN, { message: `Ya existe un producto con el código ${code}`, details: { code } }) }
}

export class OrderNotEditableError extends ConflictError {
  constructor (orderId, status, action) {
    super(ERRORS.ORDER_NOT_EDITABLE, {
      message: `No se puede ${action} el pedido ${orderId}: está en ${status} y solo se permite en PENDING. Para cancelarlo usá PATCH /api/orders/${orderId}/status`,
      details: { orderId, status, allowedStatus: 'PENDING' }
    })
  }
}

export class InvalidStatusTransitionError extends ConflictError {
  constructor (entity, from, to, allowed) {
    super(ERRORS.INVALID_STATUS_TRANSITION, {
      message: allowed.length
        ? `No se puede pasar un ${entity} de ${from} a ${to}. Desde ${from} solo se permite: ${allowed.join(', ')}`
        : `No se puede pasar un ${entity} de ${from} a ${to}: ${from} es un estado final`,
      details: { entity, from, to, allowed }
    })
  }
}

export class CourierNotAssignedError extends ConflictError {
  constructor (orderId) {
    super(ERRORS.COURIER_NOT_ASSIGNED, {
      message: `El pedido ${orderId} no puede salir a reparto: su entrega no tiene repartidor asignado`,
      details: { orderId }
    })
  }
}

export class LastAdminError extends ConflictError {
  constructor () { super(ERRORS.LAST_ADMIN) }
}

// ---------- Disponibilidad ----------

export class DatabaseUnavailableError extends AppError {
  constructor (health) {
    super(ERRORS.DATABASE_UNAVAILABLE, { details: health })
    this.isOperational = false
  }
}

// ---------- Archivos ----------

export class FileError extends AppError {}

export class FileRequiredError extends FileError {
  constructor (field) {
    super(ERRORS.FILE_REQUIRED, {
      message: `Falta el archivo: enviálo como multipart/form-data en el campo "${field}"`,
      details: { field }
    })
  }
}

export class UnexpectedFileFieldError extends FileError {
  constructor (received, expected) {
    super(ERRORS.UNEXPECTED_FILE_FIELD, {
      message: `El archivo llegó en el campo "${received}", pero se espera en "${expected}"`,
      details: { received, expected }
    })
  }
}

export class TooManyFilesError extends FileError {
  constructor (max) {
    super(ERRORS.TOO_MANY_FILES, { message: `Solo se acepta ${max} archivo por petición`, details: { max } })
  }
}

export class InvalidMultipartError extends FileError {
  constructor (reason) {
    super(ERRORS.INVALID_MULTIPART, { details: { reason } })
  }
}

export class InvalidDocumentTypeError extends FileError {
  constructor (value, allowed, reason) {
    super(ERRORS.INVALID_DOCUMENT_TYPE, {
      message: reason ?? `Tipo de documento inválido "${value}". Valores permitidos: ${allowed.join(', ')}`,
      details: { field: 'documentType', value, allowed }
    })
  }
}

export class FileTooLargeError extends FileError {
  constructor (maxMb) {
    super(ERRORS.FILE_TOO_LARGE, {
      message: `El archivo supera el tamaño máximo de ${maxMb} MB`,
      details: { maxSizeMB: maxMb }
    })
  }
}

export class InvalidFileTypeError extends FileError {
  constructor ({ mimeType, extension, allowed, reason }) {
    super(ERRORS.INVALID_FILE_TYPE, {
      message: reason ?? `Tipo de archivo no permitido (${mimeType}, ${extension || 'sin extensión'}). Se aceptan: ${allowed.join(', ')}`,
      details: { mimeType, extension, allowed }
    })
  }
}

export class DocumentNotFoundError extends NotFoundError {
  constructor (entity, entityId, documentId) {
    super(ERRORS.DOCUMENT_NOT_FOUND, {
      message: `No existe el documento ${documentId} en ${entity} ${entityId}`,
      details: { entity, entityId, documentId }
    })
  }
}

export class FileSaveError extends FileError {
  constructor (cause) {
    super(ERRORS.FILE_SAVE_FAILED, { details: { reason: cause?.message ?? null }, cause })
    this.isOperational = false
  }
}

// ---------- Mocks ----------

// Elige el código según el problema: no es entero, es <= 0 o supera el máximo.
export class InvalidMockQuantityError extends MockError {
  constructor (value, { min, max }) {
    const number = Number(value)
    let definition = ERRORS.MOCK_INVALID_QUANTITY
    if (Number.isInteger(number) && number < min) definition = ERRORS.MOCK_NEGATIVE_QUANTITY
    else if (Number.isInteger(number) && number > max) definition = ERRORS.MOCK_QUANTITY_EXCEEDED

    super(definition, {
      message: `${definition.message}: se recibió "${value}" y debe ser un entero entre ${min} y ${max}`,
      details: { field: 'qty', value, min, max }
    })
  }
}

export class InvalidMockEntityError extends MockError {
  constructor (value, allowed) {
    super(ERRORS.MOCK_INVALID_ENTITY, {
      message: `Entidad de mocks inválida "${value}". Valores permitidos: ${allowed.join(', ')}`,
      details: { field: 'entity', value, allowed }
    })
  }
}

export class MockDependencyError extends MockError {
  constructor (entity, missing, hint) {
    super(ERRORS.MOCK_MISSING_DEPENDENCIES, {
      message: `No se puede generar ${entity}: faltan ${missing} en la base. ${hint}`,
      details: { entity, missing }
    })
  }
}

export class SeedingDisabledError extends ForbiddenError {
  constructor (environment) {
    super(ERRORS.SEEDING_DISABLED, {
      message: `La carga de datos de prueba está deshabilitada en el entorno "${environment}"`,
      details: { environment }
    })
  }
}

export class MockGenerationError extends MockError {
  constructor (entity, cause) {
    super(ERRORS.MOCK_GENERATION_FAILED, {
      message: `Falló la generación de ${entity} de prueba`,
      details: { entity, reason: cause?.message ?? null },
      cause
    })
  }
}

export class MockSeedError extends MockError {
  constructor (entity, cause, rollback) {
    super(ERRORS.MOCK_SEED_FAILED, {
      message: `Falló la carga de ${entity} en MongoDB. ${rollback.done ? 'Se revirtieron los registros del lote.' : 'No se pudo revertir el lote completo.'}`,
      details: { entity, reason: cause?.message ?? null, rollback },
      cause
    })
  }
}

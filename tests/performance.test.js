import { expect } from 'chai'
import { api, expectSuccess, expectError, expectPage } from './helpers/api.helper.js'
import { clearDatabase } from './helpers/db.helper.js'
import { createCustomer, buildUser } from './helpers/fixtures.js'
import { PAGINATION, MOCK_ENTITIES, USER_ROLES } from '../src/constants/index.js'

const TOTAL_USERS = 12

describe('Performance — paginación y límites', () => {
  before(async () => {
    await clearDatabase()
    // Datos controlados: 12 clientes cargados con el módulo de mocks.
    const res = await api.post('/api/mocks/seed').query({ entity: MOCK_ENTITIES.USERS, role: USER_ROLES.USER, qty: TOTAL_USERS })
    expect(res.status).to.equal(201)
  })
  after(clearDatabase)

  describe('Listados paginados', () => {
    it(`por defecto devuelve ${PAGINATION.DEFAULT_LIMIT} elementos y los datos de la página`, async () => {
      const res = await api.get('/api/users')
      const users = expectPage(res)
      expect(users).to.have.lengthOf(PAGINATION.DEFAULT_LIMIT)
      expect(res.body.payload.pagination).to.deep.equal({
        page: 1, limit: PAGINATION.DEFAULT_LIMIT, totalItems: TOTAL_USERS, totalPages: 2, hasPrevPage: false, hasNextPage: true
      })
    })

    it('page y limit recorren la colección sin repetir elementos', async () => {
      const pages = []
      for (const page of [1, 2, 3]) {
        const res = await api.get('/api/users').query({ page, limit: 5 })
        pages.push(expectPage(res))
        expect(res.body.payload.pagination).to.include({ page, limit: 5, totalItems: TOTAL_USERS, totalPages: 3 })
      }
      expect(pages.map((p) => p.length)).to.deep.equal([5, 5, 2])
      const ids = pages.flat().map((u) => u._id)
      expect(new Set(ids).size).to.equal(TOTAL_USERS)
    })

    it('una página fuera de rango devuelve una lista vacía, no un error', async () => {
      const res = await api.get('/api/users').query({ page: 99 })
      expect(expectPage(res)).to.deep.equal([])
      expect(res.body.payload.pagination).to.include({ page: 99, hasNextPage: false, hasPrevPage: true })
    })

    it('los listados de pedidos, entregas y productos también están paginados', async () => {
      for (const path of ['/api/orders', '/api/deliveries', '/api/products']) {
        const res = await api.get(path).query({ limit: 3 })
        expectPage(res)
        expect(res.body.payload.pagination.limit).to.equal(3)
      }
    })

    const invalid = [
      { query: { limit: PAGINATION.MAX_LIMIT + 1 }, field: 'limit', label: `limit mayor a ${PAGINATION.MAX_LIMIT}` },
      { query: { limit: 0 }, field: 'limit', label: 'limit cero' },
      { query: { limit: -5 }, field: 'limit', label: 'limit negativo' },
      { query: { page: 0 }, field: 'page', label: 'page cero' },
      { query: { page: 'abc' }, field: 'page', label: 'page no numérica' }
    ]
    for (const { query, field, label } of invalid) {
      it(`400 INVALID_PAGINATION: ${label}`, async () => {
        const error = expectError(await api.get('/api/orders').query(query), 400, 'INVALID_PAGINATION')
        expect(error.details.field).to.equal(field)
      })
    }
  })

  describe('Tamaño de las respuestas', () => {
    it('el listado de usuarios no incluye contraseña ni documentos; el detalle sí incluye documentos', async () => {
      const [first] = expectPage(await api.get('/api/users').query({ limit: 1 }))
      expect(first).to.not.have.any.keys('password', 'documents', 'isDeleted')

      const detail = expectSuccess(await api.get(`/api/users/${first._id}`))
      expect(detail).to.have.property('documents')
    })

    it('el listado de entregas no incluye los comprobantes', async () => {
      await api.post('/api/mocks/seed').query({ entity: MOCK_ENTITIES.ALL, qty: 5 })
      const deliveries = expectPage(await api.get('/api/deliveries'))
      deliveries.forEach((d) => expect(d).to.not.have.property('proofs'))
    })

    it('las respuestas grandes se envían comprimidas (gzip)', async () => {
      const res = await api.get('/api/docs.json').set('Accept-Encoding', 'gzip')
      expect(res.status).to.equal(200)
      expect(res.headers['content-encoding']).to.equal('gzip')
    })

    it('no expone la tecnología del servidor (sin X-Powered-By)', async () => {
      const res = await api.get('/health')
      expect(res.headers).to.not.have.property('x-powered-by')
    })
  })

  describe('Límite del body JSON', () => {
    it('413 REQUEST_TOO_LARGE: body de más de 100kb', async () => {
      const huge = buildUser({ firstName: 'x'.repeat(150 * 1024) })
      const error = expectError(await api.post('/api/users').send(huge), 413, 'REQUEST_TOO_LARGE')
      expect(error.details).to.deep.equal({ limit: '100kb' })
    })

    it('un body normal se sigue aceptando', async () => {
      const user = await createCustomer()
      expect(user._id).to.match(/^[a-f\d]{24}$/)
    })
  })
})

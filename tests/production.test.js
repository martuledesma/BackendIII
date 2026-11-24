import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import request from 'supertest'
import { expect } from 'chai'
import { api, expectSuccess, expectError } from './helpers/api.helper.js'
import { createApp } from '../src/app.js'
import { config } from '../src/config/index.js'
import { ENVIRONMENTS } from '../src/constants/index.js'

const SERVER_PATH = fileURLToPath(new URL('../src/server.js', import.meta.url))

// Arranca src/server.js en una carpeta vacía (sin .env) solo con las variables indicadas.
const startServerWith = (env) => {
  const cwd = mkdtempSync(path.join(tmpdir(), 'shipnow-env-'))
  try {
    const result = spawnSync(process.execPath, [SERVER_PATH], {
      cwd,
      env: { PATH: process.env.PATH, ...env },
      encoding: 'utf8',
      timeout: 15000
    })
    return { code: result.status, output: `${result.stdout}${result.stderr}` }
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}

const VALID_ENV = { PORT: '8090', NODE_ENV: ENVIRONMENTS.PRODUCTION, MONGODB_URI: 'mongodb://localhost:27017/shipnow' }

describe('Producción — health check, endpoints internos y configuración', () => {
  describe('Health check', () => {
    for (const route of ['/health', '/api/health']) {
      it(`200 ${route}: estado, entorno, uptime y timestamp`, async () => {
        const res = await api.get(route)
        const health = expectSuccess(res)
        expect(health).to.have.all.keys('status', 'environment', 'version', 'uptime', 'timestamp', 'database')
        expect(health).to.include({ status: 'ok', environment: ENVIRONMENTS.TEST, database: 'connected' })
        expect(health.uptime).to.be.a('number').and.at.least(0)
        expect(Number.isNaN(Date.parse(health.timestamp))).to.equal(false)
        expect(res.headers['cache-control']).to.equal('no-store')
      })
    }

    it('no expone información sensible', async () => {
      const res = await api.get('/api/health')
      const text = JSON.stringify(res.body)
      expect(text).to.not.include(config.mongoUri)
      expect(text).to.not.match(/mongodb(\+srv)?:\/\//)
      expect(text).to.not.match(/password|secret|MONGODB_URI/i)
    })
  })

  describe('Criterio de endpoints internos', () => {
    // Misma app que en producción: mocks y logger test deshabilitados, Swagger habilitado.
    const productionApi = request(createApp({ swagger: true, mocks: false, loggerTest: false }))

    it('fuera de producción (tests) mocks y logger test están disponibles', async () => {
      expect(config.features).to.deep.equal({ swagger: true, mocks: true, loggerTest: true })
      expect((await api.get('/api/mocks/users').query({ qty: 1 })).status).to.equal(200)
      expect((await api.get('/api/loggerTest')).status).to.equal(200)
    })

    it('404 ROUTE_NOT_FOUND: con la configuración de producción no existen /api/mocks ni /api/loggerTest', async () => {
      expectError(await productionApi.get('/api/mocks/users'), 404, 'ROUTE_NOT_FOUND')
      expectError(await productionApi.post('/api/mocks/seed'), 404, 'ROUTE_NOT_FOUND')
      expectError(await productionApi.get('/api/loggerTest'), 404, 'ROUTE_NOT_FOUND')
    })

    it('en producción Swagger sigue disponible pero ya no documenta Mocks ni Logger', async () => {
      const res = await productionApi.get('/api/docs.json')
      expect(res.status).to.equal(200)
      const paths = Object.keys(res.body.paths)
      expect(paths.some((p) => p.startsWith('/api/mocks'))).to.equal(false)
      expect(paths).to.not.include('/api/loggerTest')
      const tags = res.body.tags.map((t) => t.name)
      expect(tags).to.not.include('Mocks')
      expect(tags).to.not.include('Logger')
      expect(paths).to.include.members(['/api/health', '/api/orders', '/api/users'])
    })

    it('con ENABLE_SWAGGER=false la documentación no existe', async () => {
      const noDocsApi = request(createApp({ swagger: false, mocks: false, loggerTest: false }))
      expectError(await noDocsApi.get('/api/docs.json'), 404, 'ROUTE_NOT_FOUND')
      expect((await noDocsApi.get('/health')).status).to.equal(200)
    })
  })

  describe('Validación de variables al arrancar', function () {
    this.timeout(30000)

    it('sin MONGODB_URI la app no arranca y lo informa', () => {
      const { code, output } = startServerWith({ PORT: '8090', NODE_ENV: ENVIRONMENTS.PRODUCTION })
      expect(code).to.equal(1)
      expect(output).to.include('Faltan variables de entorno obligatorias: MONGODB_URI')
    })

    it('con un PORT inválido la app no arranca', () => {
      const { code, output } = startServerWith({ ...VALID_ENV, PORT: 'abc' })
      expect(code).to.equal(1)
      expect(output).to.include('PORT debe ser un número entero')
    })

    it('con un LOG_LEVEL inválido la app no arranca', () => {
      const { code, output } = startServerWith({ ...VALID_ENV, LOG_LEVEL: 'verbose' })
      expect(code).to.equal(1)
      expect(output).to.include('LOG_LEVEL debe ser uno de')
    })

    it('con un booleano inválido en ENABLE_MOCKS la app no arranca', () => {
      const { code, output } = startServerWith({ ...VALID_ENV, ENABLE_MOCKS: 'si' })
      expect(code).to.equal(1)
      expect(output).to.include('ENABLE_MOCKS debe ser "true" o "false"')
    })
  })
})

// Health check: estado de la API para Docker, balanceadores o monitoreo.
// Solo expone datos no sensibles: estado, entorno, uptime, fecha, versión y si la base está conectada.
// Nunca devuelve la URI de la base, variables de entorno, rutas del servidor ni datos de usuarios.
import { readFileSync } from 'node:fs'
import { config } from '../config/index.js'
import { healthRepository } from '../repositories/health.repository.js'
import { DatabaseUnavailableError } from '../errors/index.js'

const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))

export const healthService = {
  getHealth: () => {
    const database = healthRepository.getDatabaseState()
    const health = {
      status: database === 'connected' ? 'ok' : 'degraded',
      environment: config.nodeEnv,
      version,
      uptime: Math.round(process.uptime()), // segundos desde que arrancó el proceso
      timestamp: new Date().toISOString(),
      database
    }
    // Sin base de datos la API no puede atender pedidos: 503 para que Docker o el balanceador lo detecten.
    if (database !== 'connected') throw new DatabaseUnavailableError(health)
    return health
  }
}

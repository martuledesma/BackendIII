// Estado de la conexión con MongoDB. Es el único dato de infraestructura que consulta el health check.
import mongoose from 'mongoose'

const STATES = Object.freeze({ 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' })

export const healthRepository = {
  getDatabaseState: () => STATES[mongoose.connection.readyState] ?? 'unknown'
}

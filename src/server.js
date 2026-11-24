// Punto de arranque.
// La configuración se importa de forma dinámica para poder registrar como FATAL
// un error de variables de entorno (en ese caso el logger compartido todavía no existe).
import { createAppLogger, flushLogger } from './config/logger.factory.js'

const fatalExit = async (logger, message, error) => {
  logger.fatal(`${message}: ${error.message}`)
  await flushLogger(logger)
  process.exit(1)
}

let config, logger, connectDB
try {
  ({ config, logger, connectDB } = await import('./config/index.js'))
} catch (error) {
  // Logger de emergencia con la configuración por defecto: escribe en consola y en logs/error.log.
  await fatalExit(createAppLogger(), 'Configuración de entorno inválida, la app no puede arrancar', error)
}

// Errores que se escaparon de todo manejo: se registran como fatales y se cierra el proceso.
process.on('unhandledRejection', (reason) => {
  fatalExit(logger, 'Promesa rechazada sin manejar', reason instanceof Error ? reason : new Error(String(reason)))
})
process.on('uncaughtException', (error) => fatalExit(logger, 'Excepción no capturada', error))

try {
  await connectDB()
} catch (error) {
  await fatalExit(logger, 'No se pudo conectar a MongoDB al iniciar', error)
}

const { default: app } = await import('./app.js')
const { cleanTmpUploads } = await import('./config/multer.config.js')

// Archivos temporales que quedaron de una ejecución anterior interrumpida (async, no bloquea el arranque).
cleanTmpUploads()
  .then((removed) => removed && logger.warning(`Se borraron ${removed} archivos temporales de cargas anteriores`))
  .catch((error) => logger.error(`No se pudo limpiar la carpeta temporal de uploads: ${error.message}`))

// Criterio de endpoints internos aplicado (ver README → Producción y Docker).
const { features } = config
logger.info(`Endpoints internos: Swagger ${features.swagger ? 'ON' : 'OFF'} · Mocks ${features.mocks ? 'ON' : 'OFF'} · Logger test ${features.loggerTest ? 'ON' : 'OFF'}`)
if (config.isProduction && (features.mocks || features.loggerTest)) {
  logger.warning('Hay endpoints internos habilitados en producción (ENABLE_MOCKS / ENABLE_LOGGER_TEST)')
}

const server = app.listen(config.port, () => {
  logger.info(`Servidor ShipNow escuchando en el puerto ${config.port} (${config.nodeEnv})`)
  if (features.swagger) logger.info(`Documentación disponible en ${config.publicUrl}/api/docs`)
})

server.on('error', (error) => {
  const reason = error.code === 'EADDRINUSE' ? new Error(`el puerto ${config.port} ya está en uso`) : error
  fatalExit(logger, 'No se pudo levantar el servidor HTTP', reason)
})

// Apagado ordenado: Docker (docker stop) y las plataformas de despliegue mandan SIGTERM.
// Se dejan de aceptar conexiones, se terminan las peticiones en curso y se cierra MongoDB.
const SHUTDOWN_TIMEOUT_MS = 10000
let shuttingDown = false
const shutdown = async (signal) => {
  if (shuttingDown) return
  shuttingDown = true
  logger.info(`Señal ${signal} recibida: cerrando el servidor...`)
  const forceExit = setTimeout(() => {
    logger.error('El cierre tardó demasiado: se fuerza la salida')
    process.exit(1)
  }, SHUTDOWN_TIMEOUT_MS)
  forceExit.unref()

  server.close(async () => {
    const { default: mongoose } = await import('mongoose')
    await mongoose.disconnect()
    logger.info('Servidor y conexión a MongoDB cerrados correctamente')
    await flushLogger(logger)
    process.exit(0)
  })
}
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))

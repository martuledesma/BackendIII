// Configuración ÚNICA del logger (Winston). Define niveles, formato, salidas y comportamiento por entorno.
// No lee process.env: recibe el entorno ya validado por env.config.js.
// Está separada de logger.js para poder crear un logger de emergencia si la configuración
// de entorno falla al arrancar (ver server.js).
import winston from 'winston'
import DailyRotateFile from 'winston-daily-rotate-file'
import { ENVIRONMENTS, LOG_LEVELS, LOG_FILES } from '../constants/index.js'

const { combine, timestamp, errors, printf, colorize, splat } = winston.format

// Colores de consola por nivel.
winston.addColors({
  fatal: 'bold white redBG',
  error: 'red',
  warning: 'yellow',
  info: 'green',
  http: 'cyan',
  debug: 'gray'
})

// Qué se registra en cada entorno.
// - development: consola completa (desde debug, con colores); archivo general desde http.
// - production: actividad en los archivos (desde info). La consola solo muestra fallas fatales.
// - test: actividad en los archivos (desde info). La consola solo muestra fallas fatales.
// La consola completa es solo para desarrollo; se puede forzar con LOG_CONSOLE=true (por ejemplo,
// para ver la actividad con `docker logs`). Los fatales siempre salen por consola: si la app no puede
// arrancar, el motivo tiene que verse aunque no haya acceso a los archivos.
const ENVIRONMENT_SETTINGS = Object.freeze({
  [ENVIRONMENTS.DEVELOPMENT]: { console: true, level: 'debug', fileLevel: 'http', colors: true },
  [ENVIRONMENTS.PRODUCTION]: { console: false, level: 'info', fileLevel: 'info', colors: false },
  [ENVIRONMENTS.TEST]: { console: false, level: 'info', fileLevel: 'info', colors: false }
})

// Nivel de la consola cuando está "apagada": solo fatal.
const CONSOLE_OFF_LEVEL = 'fatal'

// Ancho fijo para alinear los mensajes: "[warning] " ocupa 10 caracteres.
const LEVEL_COLUMN_WIDTH = 10
const LEVEL = Symbol.for('level')

// Formato: 2026-08-01 10:12:03 [info]    Mensaje {metadatos}
const lineFormat = printf((info) => {
  const rawLevel = info[LEVEL]
  const padding = ' '.repeat(Math.max(1, LEVEL_COLUMN_WIDTH - rawLevel.length - 2))
  const { timestamp: time, level, message, stack, ...meta } = info
  const metaText = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : ''
  const stackText = stack ? `\n${stack}` : ''
  return `${time} [${level}]${padding}${message}${metaText}${stackText}`
})

const baseFormat = [
  errors({ stack: true }), // si se loguea un Error, incluye el stack
  splat(),
  timestamp({ format: 'YYYY-MM-DD HH:mm:ss' })
]

/**
 * Configuración efectiva del logger.
 * @param {string} nodeEnv entorno
 * @param {string|null} levelOverride LOG_LEVEL: reemplaza el nivel de la consola y del archivo general
 * @param {boolean|null} consoleOverride LOG_CONSOLE: fuerza la consola completa (true) o solo fatal (false)
 * logs/error.log siempre guarda solo error y fatal.
 */
export const getLoggerSettings = (nodeEnv, levelOverride = null, consoleOverride = null) => {
  const defaults = ENVIRONMENT_SETTINGS[nodeEnv] ?? ENVIRONMENT_SETTINGS[ENVIRONMENTS.DEVELOPMENT]
  const level = levelOverride ?? defaults.level
  const consoleEnabled = consoleOverride ?? defaults.console
  return {
    consoleEnabled,
    consoleLevel: consoleEnabled ? level : CONSOLE_OFF_LEVEL,
    fileLevel: levelOverride ?? defaults.fileLevel,
    colors: defaults.colors
  }
}

export const createAppLogger = (nodeEnv = ENVIRONMENTS.DEVELOPMENT, levelOverride = null, consoleOverride = null) => {
  const settings = getLoggerSettings(nodeEnv, levelOverride, consoleOverride)

  const transports = [
    // Consola (completa solo en desarrollo; en el resto, solo fatal). error y fatal van a stderr.
    new winston.transports.Console({
      level: settings.consoleLevel,
      stderrLevels: ['fatal', 'error'],
      format: settings.colors
        ? combine(...baseFormat, colorize(), lineFormat)
        : combine(...baseFormat, lineFormat)
    }),

    // logs/error.log → SOLO error y fatal. Rotación por tamaño: al llegar a 5 MB se renombra
    // (error1.log, error2.log...) y se conservan como máximo 5 archivos.
    new winston.transports.File({
      filename: LOG_FILES.ERROR,
      level: 'error',
      maxsize: LOG_FILES.ERROR_MAX_SIZE_BYTES,
      maxFiles: LOG_FILES.ERROR_MAX_FILES,
      tailable: true, // error.log siempre es el archivo más reciente
      format: combine(...baseFormat, lineFormat)
    }),

    // logs/combined-AAAA-MM-DD.log → historial general (actividad), un archivo por día.
    // logs/combined.log es un acceso directo (symlink) al archivo del día.
    // Se comprimen los días anteriores y se borran los de más de 14 días (o al superar 20 MB por archivo).
    new DailyRotateFile({
      createSymlink: true,
      symlinkName: LOG_FILES.COMBINED_SYMLINK,
      filename: LOG_FILES.COMBINED_PATTERN,
      datePattern: 'YYYY-MM-DD',
      level: settings.fileLevel,
      maxSize: LOG_FILES.COMBINED_MAX_SIZE,
      maxFiles: LOG_FILES.COMBINED_RETENTION,
      zippedArchive: true,
      format: combine(...baseFormat, lineFormat)
    })
  ]

  return winston.createLogger({
    levels: LOG_LEVELS, // fatal, error, warning, info, http, debug
    level: 'debug', // cada transport filtra con su propio nivel
    transports,
    exitOnError: false
  })
}

// Espera a que los archivos terminen de escribirse (usar antes de process.exit).
export const flushLogger = (logger, timeoutMs = 2000) =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, timeoutMs)
    logger.on('finish', () => { clearTimeout(timer); resolve() })
    logger.end()
  })

// Único archivo del proyecto que lee process.env.
// Carga el archivo de entorno, valida las variables y exporta un objeto ya tipado y congelado.
// Si falta una variable crítica o alguna tiene un valor inválido, la app NO arranca.
import dotenv from 'dotenv'
import { ENVIRONMENTS, LOG_LEVELS } from '../constants/index.js'

// - `npm test` corre con NODE_ENV=test y carga .env.test (con su propia base de datos).
// - En Docker no hay archivo .env dentro de la imagen: las variables llegan con --env-file
//   o desde la plataforma de despliegue, y dotenv no pisa las que ya existen.
const ENV_FILE = process.env.NODE_ENV === ENVIRONMENTS.TEST ? '.env.test' : '.env'
dotenv.config({ path: ENV_FILE, quiet: true })

const REQUIRED_VARS = ['PORT', 'MONGODB_URI', 'NODE_ENV']
const BOOLEAN_VALUES = ['true', 'false']

const fail = (message) => {
  throw new Error(`[config] ${message}. Revisá tus variables de entorno (archivo ${ENV_FILE}, --env-file de Docker o la plataforma).`)
}

const read = (key) => {
  const value = process.env[key]
  return value === undefined || value.trim() === '' ? undefined : value.trim()
}

// ---------- Obligatorias ----------

const missing = REQUIRED_VARS.filter((key) => read(key) === undefined)
if (missing.length > 0) {
  fail(`Faltan variables de entorno obligatorias: ${missing.join(', ')}`)
}

const port = Number(read('PORT'))
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  fail(`PORT debe ser un número entero entre 1 y 65535 (valor recibido: "${read('PORT')}")`)
}

const mongoUri = read('MONGODB_URI')
if (!/^mongodb(\+srv)?:\/\//.test(mongoUri)) {
  fail('MONGODB_URI debe empezar con "mongodb://" o "mongodb+srv://"')
}

const nodeEnv = read('NODE_ENV')
const validEnvs = Object.values(ENVIRONMENTS)
if (!validEnvs.includes(nodeEnv)) {
  fail(`NODE_ENV debe ser uno de: ${validEnvs.join(', ')} (valor recibido: "${nodeEnv}")`)
}
const isProduction = nodeEnv === ENVIRONMENTS.PRODUCTION

// ---------- Opcionales (con valor por defecto según el entorno) ----------

const readBoolean = (key, defaultValue) => {
  const value = read(key)
  if (value === undefined) return defaultValue
  if (!BOOLEAN_VALUES.includes(value.toLowerCase())) fail(`${key} debe ser "true" o "false" (valor recibido: "${value}")`)
  return value.toLowerCase() === 'true'
}

// LOG_CONSOLE: la consola completa es solo para desarrollo. true la fuerza (por ejemplo en Docker,
// para ver la actividad con `docker logs`); false la apaga también en desarrollo.
const logConsole = readBoolean('LOG_CONSOLE', null)

// LOG_LEVEL: si no se define, cada entorno usa su nivel por defecto (ver logger.factory.js).
const logLevel = read('LOG_LEVEL')
if (logLevel !== undefined && !(logLevel in LOG_LEVELS)) {
  fail(`LOG_LEVEL debe ser uno de: ${Object.keys(LOG_LEVELS).join(', ')} (valor recibido: "${logLevel}")`)
}

// PUBLIC_URL: URL con la que se accede a la API desde afuera (la usa Swagger como servidor).
const publicUrl = (read('PUBLIC_URL') ?? `http://localhost:${port}`).replace(/\/+$/, '')
if (!/^https?:\/\/[^\s]+$/.test(publicUrl)) {
  fail(`PUBLIC_URL debe ser una URL http(s) válida (valor recibido: "${publicUrl}")`)
}

// Endpoints internos. Criterio: mocks y logger test solo existen fuera de producción;
// Swagger queda habilitado en todos los entornos (documenta la API pública). Los tres se pueden forzar.
const features = Object.freeze({
  swagger: readBoolean('ENABLE_SWAGGER', true),
  mocks: readBoolean('ENABLE_MOCKS', !isProduction),
  loggerTest: readBoolean('ENABLE_LOGGER_TEST', !isProduction)
})

export const config = Object.freeze({
  port,
  mongoUri,
  nodeEnv,
  isProduction,
  logLevel: logLevel ?? null,
  logConsole,
  publicUrl,
  features
})

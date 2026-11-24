# ShipNow API — imagen de producción
# Construir:  docker build -t shipnow-api .
# Ejecutar:   docker run --rm -p 8080:8080 --env-file .env.production shipnow-api

# Imagen base oficial de Node (LTS) sobre Alpine: liviana y con npm incluido.
FROM node:22-alpine

WORKDIR /app

# Valores por defecto de la imagen. Las variables reales (MONGODB_URI, etc.) llegan al ejecutar
# el contenedor con --env-file o desde la plataforma: nunca se copian archivos .env a la imagen.
ENV NODE_ENV=production \
    PORT=8080

# 1) Dependencias primero: si package*.json no cambia, Docker reutiliza esta capa en cada build.
#    `npm ci` instala exactamente lo del package-lock; --omit=dev deja afuera mocha, chai y supertest.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# 2) Código de la app (el .dockerignore deja afuera tests, .env, logs, uploads, .git, etc.).
COPY src ./src

# 3) Carpetas que la app escribe en tiempo de ejecución, y usuario sin privilegios de root.
RUN mkdir -p logs uploads && chown -R node:node /app
USER node

# Puerto en el que escucha la API dentro del contenedor (igual a PORT).
EXPOSE 8080

# Docker marca el contenedor como "unhealthy" si /health no responde 200 (por ejemplo, sin MongoDB).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://localhost:' + (process.env.PORT || 8080) + '/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Ejecuta la app con el script de producción del package.json (node src/server.js).
CMD ["npm", "start"]

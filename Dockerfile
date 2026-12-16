# ShipNow API — imagen de producción (multi-stage)
#
#   docker build -t shipnow-api .
#   docker run --rm -p 8080:8080 --env-file .env.production shipnow-api
#   (o, con MongoDB incluido: docker compose up --build)

# ---------- Etapa 1: dependencias ----------
# Instala solo las dependencias de producción. Esta etapa se descarta: a la imagen final
# pasa únicamente node_modules (sin caché de npm ni archivos intermedios).
FROM node:22-alpine AS deps
WORKDIR /app

# Si package*.json no cambia, Docker reutiliza esta capa y no vuelve a instalar.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# ---------- Etapa 2: imagen final ----------
FROM node:22-alpine AS runtime
WORKDIR /app

# Valores por defecto de la imagen. Las variables reales (MONGODB_URI, etc.) llegan al ejecutar
# el contenedor (--env-file, environment de compose o la plataforma): nunca se copian archivos .env.
ENV NODE_ENV=production \
    PORT=8080

# Dependencias desde la etapa anterior + código de la app, con dueño el usuario sin privilegios `node`.
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json ./
COPY --chown=node:node src ./src

# Carpetas que la app escribe en tiempo de ejecución (en compose se montan como volúmenes).
RUN mkdir -p logs uploads && chown node:node logs uploads
USER node

# Puerto en el que escucha la API dentro del contenedor (igual a PORT).
EXPOSE 8080

# Docker marca el contenedor como "unhealthy" si /health no responde 200 (por ejemplo, sin MongoDB).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://localhost:' + (process.env.PORT || 8080) + '/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Ejecuta la app con el script de producción del package.json (node src/server.js).
CMD ["npm", "start"]

# Makes backups and checks them: the tools of MongoDB, age for encrypting, and the server's own code for the checks.
# Install-Backup.ps1 builds it. The server on a host does not use this file.
FROM node:22-slim AS server
WORKDIR /app/Backend
COPY Backend/package.json Backend/package-lock.json ./
RUN npm ci --omit=dev

FROM mongo:8.0
RUN apt-get update && apt-get install -y --no-install-recommends age && rm -rf /var/lib/apt/lists/*
COPY --from=server /usr/local/bin/node /usr/local/bin/
WORKDIR /app
COPY --from=server /app/Backend Backend
COPY Backend/src Backend/src
COPY Frontend/package.json Frontend/
COPY Frontend/src/domain Frontend/src/domain
COPY Frontend/src/components/glyphs.js Frontend/src/components/
COPY ops/*.js ops/
USER mongodb
ENTRYPOINT []
CMD ["node", "ops/backup.js"]

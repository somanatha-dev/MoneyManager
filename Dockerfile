# The server together with the website, for a host. See DEPLOY.md.
FROM node:22-slim AS website
WORKDIR /app/Frontend
COPY Frontend/package.json Frontend/package-lock.json ./
RUN npm ci
COPY Frontend/ ./
RUN npm run build

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app/Backend
COPY Backend/package.json Backend/package-lock.json ./
RUN npm ci --omit=dev
COPY Backend/server.js ./
COPY Backend/src ./src
# The server works out figures with the same code as the website.
COPY Frontend/package.json ../Frontend/
COPY Frontend/src/domain ../Frontend/src/domain
COPY Frontend/src/components/glyphs.js ../Frontend/src/components/
COPY --from=website /app/Frontend/dist ../Frontend/dist
USER node
EXPOSE 4080
CMD ["node", "server.js"]

# Production image: Node server (Nitro node-server) + Postgres via DATABASE_URL.
FROM node:22-slim AS build
WORKDIR /app
RUN npm install -g bun@1.4.2
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
# VITE_* values are baked into the browser bundle at build time.
ARG VITE_PUBLIC_BASE_DOMAIN=""
ENV VITE_PUBLIC_BASE_DOMAIN=$VITE_PUBLIC_BASE_DOMAIN
RUN NITRO_PRESET=node-server bun run build

FROM node:22-slim
WORKDIR /app
RUN npm install -g bun@1.4.2 && npm cache clean --force
ENV NODE_ENV=production PORT=3000
# The server bundle is self-contained; node_modules, src/server and drizzle are only
# needed by the migrate/seed scripts that run before it starts.
COPY --from=build /app/package.json /app/tsconfig.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.output ./.output
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/src/server ./src/server
USER node
EXPOSE 3000
CMD ["sh", "scripts/start.sh"]

#!/bin/sh
# Production start: bring the database up to date, make sure the superadmin from the
# environment exists, then start the server. Used by the Dockerfile.
set -e
bun scripts/migrate.ts
if [ -n "$ADMIN_USERNAME" ]; then
  bun scripts/seed.ts
else
  echo "ADMIN_USERNAME er ikke sat; springer oprettelse af superadmin over."
fi
exec node .output/server/index.mjs

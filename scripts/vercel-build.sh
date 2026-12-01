#!/bin/sh
# Vercel build (vercel.json → buildCommand). Vercel has no start step, so the database is
# brought up to date and the superadmin from the environment is made sure of here, before the
# app is built. Preview deployments should point at their own database (a Neon branch), or
# leave DATABASE_URL unset for Preview, so they never migrate production.
set -e
if [ -n "$DATABASE_URL" ]; then
  bun scripts/migrate.ts
  if [ -n "$ADMIN_USERNAME" ]; then
    bun scripts/seed.ts
  else
    echo "ADMIN_USERNAME er ikke sat; springer oprettelse af superadmin over."
  fi
else
  echo "DATABASE_URL er ikke sat; springer migrationer over."
fi
NITRO_PRESET=vercel bun run build

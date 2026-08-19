#!/bin/sh
# Container entrypoint: apply pending Prisma migrations, make sure the
# baseline roles/permissions/admin user exist, then hand off to the actual
# process (normally `node server.js`, passed in as CMD).
#
# Both steps below are safe to run on every container start, not just the
# first one:
#   - `prisma migrate deploy` only applies migrations that haven't been
#     applied yet; it's a no-op against an up-to-date database.
#   - `prisma db seed` runs prisma/seed.ts, which upserts roles/permissions
#     and only *creates* the admin user if it doesn't already exist
#     (`update: {}` — an existing admin's password/mustChangePassword state
#     is never touched by re-seeding).
set -e

echo "[entrypoint] Applying database migrations..."
./node_modules/.bin/prisma migrate deploy

echo "[entrypoint] Ensuring baseline roles/permissions/admin user exist..."
./node_modules/.bin/prisma db seed

echo "[entrypoint] Starting application..."
exec "$@"

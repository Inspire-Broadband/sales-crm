# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Stage 1: deps — install the full dependency tree (incl. devDependencies)
# once, in a layer that only invalidates when package.json/package-lock.json
# change, so source-code edits don't force a full npm install on every build.
# ---------------------------------------------------------------------------
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---------------------------------------------------------------------------
# Stage 2: builder — generate the Prisma client and produce the Next.js
# standalone production build.
# ---------------------------------------------------------------------------
FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# prisma.config.ts (via `env("DATABASE_URL")`) fails fast if DATABASE_URL
# isn't resolvable at all, even for `prisma generate` which never actually
# connects to a database — it just needs the schema + config to parse. This
# placeholder value only exists for this build step; it is not baked into
# the runtime image (the runner stage gets its real DATABASE_URL from
# docker-compose.yml at container start).
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
# schema.prisma's generator writes into src/generated/prisma, which `next
# build` then needs on disk to type-check and bundle server code that
# imports it.
RUN npx prisma generate
RUN npm run build

# ---------------------------------------------------------------------------
# Stage 3: runner — slim production image.
#
# We intentionally do NOT copy the builder's node_modules or the
# `.next/standalone` node_modules subset that `next build` traces. Instead
# we do a fresh `npm ci --omit=dev` here. Two reasons:
#   1. This app's Docker entrypoint has to run `prisma migrate deploy` and
#      `prisma db seed` (via tsx) against the runtime database on every
#      container start — that needs the `prisma` CLI and `tsx` present in
#      node_modules, not just the `@prisma/client` runtime library that
#      Next's file-tracer would include. `prisma` and `tsx` are declared as
#      regular ("dependencies", not "devDependencies") in package.json for
#      exactly this reason — see the comment there.
#   2. Running `npm ci` fresh inside this same Alpine/musl base image
#      guarantees any platform-specific native bits (Prisma's schema-engine
#      binary, tsx's esbuild binary) are resolved for linux-musl, not
#      copied from a different stage's resolution.
# This still excludes all devDependencies (eslint, typescript, tailwind,
# vitest, prettier, and their transitive trees), the application source,
# .next/cache, and test files — the bulk of what makes a non-multi-stage
# image large.
# ---------------------------------------------------------------------------
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
# Prisma's linux-musl engine binaries dynamically link against libssl at
# runtime; Alpine's base image doesn't ship it by default.
RUN apk add --no-cache openssl

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
# `prisma db seed` (configured in prisma.config.ts as `tsx prisma/seed.ts`)
# spawns that command through the shell without automatically prepending
# node_modules/.bin the way `npm run` does — so without this, the seed step
# fails with `spawn tsx ENOENT` even though tsx is installed right here.
ENV PATH="/app/node_modules/.bin:${PATH}"

# Prisma schema + migrations + config, needed by `prisma migrate deploy`
# and `prisma db seed` at container start.
COPY prisma ./prisma
COPY prisma.config.ts ./prisma.config.ts

# schema.prisma's generator writes the actual Prisma Client source into
# src/generated/prisma (see `generator client { output = ... }`), and
# prisma/seed.ts imports directly from "../src/generated/prisma/client"
# rather than from the "@prisma/client" package. The Next.js standalone
# server bundles that import at build time so it doesn't need these files
# on disk, but `prisma db seed` runs seed.ts directly via tsx (outside
# Next's bundle), so the generated client has to actually exist here too.
COPY --from=builder /app/src/generated ./src/generated

# Next.js standalone server + trimmed server-side build output, plus the
# static assets and public files standalone output deliberately excludes.
COPY --from=builder /app/.next/standalone/server.js ./server.js
COPY --from=builder /app/.next/standalone/.next ./.next
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

COPY docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["node", "server.js"]

# Minimal placeholder for local `docker compose config` validation and
# `docker compose up`. The real multi-stage build (builder stage running
# `prisma generate` + `next build` with `output: 'standalone'`, then a slim
# runtime stage) is Task 14 — deployment hardening.
FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

EXPOSE 3000

CMD ["npm", "run", "dev"]

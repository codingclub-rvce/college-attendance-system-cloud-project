# Multi-stage standalone image for RVCE College Attendance System
ARG NODE_VERSION=22-bookworm-slim

FROM node:${NODE_VERSION} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY scripts/copy-ort-wasm.mjs scripts/
# onnxruntime-node downloads its native library here; skipping it left the server OCR without libonnxruntime.so.1.
RUN npm ci

FROM node:${NODE_VERSION} AS builder
WORKDIR /app
ARG FETCH_OCR_MODEL=true
ARG DATABASE_URL=postgresql://build:build@localhost:5432/build
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
ENV DATABASE_URL=${DATABASE_URL} \
    NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL} \
    NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN mkdir -p models/student-id-ocr
RUN if [ "${FETCH_OCR_MODEL}" = "true" ]; then node scripts/fetch-ocr-model.mjs; fi
RUN npm run build

FROM node:${NODE_VERSION} AS runner
WORKDIR /app
ARG FETCH_OCR_MODEL=true
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1 \
    STUDENT_ID_OCR_ENABLED=${FETCH_OCR_MODEL} \
    STUDENT_ID_OCR_MODEL_DIR=/app/models/student-id-ocr

# Install postgresql-client for pg_dump SQL backups & healthcheck utility
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    postgresql-client \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/.next/standalone ./
# The native ONNX runtime is loaded at run time, so the standalone trace does not always include its binaries.
COPY --from=builder /app/node_modules/onnxruntime-node ./node_modules/onnxruntime-node
    COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/drizzle ./drizzle
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/models ./models
COPY --from=builder /app/drizzle.config.ts ./drizzle.config.ts
COPY --from=builder /app/package.json ./package.json

EXPOSE 3000
USER node
CMD ["node", "server.js"]

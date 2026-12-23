#!/bin/sh
set -e

echo "[VitalPath] Applying Prisma migrations against PostgreSQL..."
cd /app/apps/api
./node_modules/.bin/prisma migrate deploy

echo "[VitalPath] Starting NestJS API on 127.0.0.1:4000..."
PORT=4000 node /app/apps/api/dist/main.js &

i=0
while [ $i -lt 30 ]; do
  if wget -qO- http://127.0.0.1:4000/api/v1/health >/dev/null 2>&1; then
    echo "[VitalPath] NestJS API is healthy and connected to PostgreSQL!"
    break
  fi
  i=$((i + 1))
  sleep 1
done

echo "[VitalPath] Starting Next.js Web on 0.0.0.0:${WEB_PORT:-7860}..."
cd /app/apps/web
exec ./node_modules/.bin/next start -H 0.0.0.0 -p "${WEB_PORT:-7860}"

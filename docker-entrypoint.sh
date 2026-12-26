#!/bin/sh
set -e

echo "Starting The Box..."

echo "Running database migrations..."
cd /app/packages/backend
npm run db:migrate

echo "Starting backend server..."
cd /app/packages/backend
if [ "$(id -u)" = "0" ]; then
  find /app/uploads ! -user thebox -exec chown -h thebox:nodejs {} + || echo "Could not change the owner of /app/uploads"
  export HOME=/tmp
  exec su-exec thebox:nodejs node dist/index.js
fi
exec node dist/index.js

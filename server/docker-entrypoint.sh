#!/bin/sh
set -e

DATA_DIR="/app/data"
DB_FILE="$DATA_DIR/maplewood_school.sqlite"

# Create data directory if it doesn't exist
mkdir -p "$DATA_DIR"

# If database doesn't exist, copy the seed database
if [ ! -f "$DB_FILE" ]; then
  echo "Database not found, copying seed database..."
  if [ -f "/app/prisma/maplewood_school.sqlite" ]; then
    cp /app/prisma/maplewood_school.sqlite "$DB_FILE"
    echo "Seed database copied successfully"
  else
    echo "Warning: No seed database found, starting with empty database"
    # Run migrations to create tables
    npx prisma migrate deploy
  fi
fi

echo "Starting server..."
exec node dist/src/main.js
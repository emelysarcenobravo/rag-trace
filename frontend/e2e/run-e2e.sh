#!/usr/bin/env bash
# Runs RagTrace's end-to-end tests against a throwaway database.
#
#   npm run test:e2e
#
# 1. Starts a disposable Postgres + pgvector container on 127.0.0.1:54330 and
#    creates the tables from backend/app/db/schema.sql. Your real database is
#    never used.
# 2. Runs Playwright (playwright.config.ts), which starts a fake Claude API,
#    the backend on port 8001 (pointed at the container and the fake API, with
#    a dummy key), and the frontend on port 5173.
# 3. Always cleans up, even if tests fail: deletes the PDF files the tests
#    uploaded (only IDs found in the test database; the sample documents are
#    stored in backend/demo_documents, not uploads/) and removes the container.
set -euo pipefail

CONTAINER="ragtrace-e2e-db"
HOST_PORT="54330"
PASSWORD="ragtrace-e2e"   # Throwaway local test database, not a secret.
IMAGE="pgvector/pgvector:pg17"

FRONTEND_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND_DIR="$(cd "$FRONTEND_DIR/../backend" && pwd)"
SCHEMA="$BACKEND_DIR/app/db/schema.sql"

cleanup() {
  if docker ps -q --filter "name=^${CONTAINER}$" | grep -q .; then
    # The backend saves uploads to backend/uploads/<document id>.pdf. Remove
    # only the files for documents in the test database.
    for id in $(docker exec "$CONTAINER" psql -U postgres -tAc "SELECT id FROM documents" 2>/dev/null || true); do
      if [[ "$id" =~ ^[0-9a-f-]{36}$ ]]; then
        rm -f "$BACKEND_DIR/uploads/$id.pdf"
      fi
    done
  fi
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
}
trap cleanup EXIT

# Remove a container left over from an interrupted run.
docker rm -f "$CONTAINER" >/dev/null 2>&1 || true

echo "Starting throwaway test database ($IMAGE) on 127.0.0.1:${HOST_PORT}…"
docker run -d --name "$CONTAINER" \
  -e POSTGRES_PASSWORD="$PASSWORD" \
  -p "127.0.0.1:$HOST_PORT:5432" \
  -v "$SCHEMA:/docker-entrypoint-initdb.d/01-schema.sql:ro" \
  "$IMAGE" >/dev/null

# Wait until the schema exists. Connecting over TCP (-h 127.0.0.1) only works
# once Postgres has finished its first-time setup.
for _ in $(seq 1 60); do
  if docker exec "$CONTAINER" psql -U postgres -h 127.0.0.1 -tAc "SELECT 1 FROM documents LIMIT 1" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
docker exec "$CONTAINER" psql -U postgres -h 127.0.0.1 -tAc "SELECT 1 FROM documents LIMIT 1" >/dev/null

export E2E_DATABASE_URL="postgresql://postgres:$PASSWORD@127.0.0.1:$HOST_PORT/postgres"

# Load the public-domain sample documents, like a real deployment would.
# Sample files live in backend/demo_documents, so cleanup never touches them.
echo "Loading sample documents into the test database…"
(cd "$BACKEND_DIR" && DATABASE_URL="$E2E_DATABASE_URL" venv/bin/python -m scripts.seed_demo)

cd "$FRONTEND_DIR"
npx playwright test "$@"

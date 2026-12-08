#!/usr/bin/env bash
# Starts a throwaway PostgreSQL cluster, applies the Supabase shim, migrations and seed,
# then runs the database integration tests against it.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
PORT="${PGPORT_TEST:-54329}"
WORK="$(mktemp -d)"
RUN_AS=()
if [ "$(id -u)" = "0" ]; then
  chown postgres "$WORK" 2>/dev/null || { echo "Run as non-root or create a postgres user"; exit 1; }
  RUN_AS=(runuser -u postgres --)
fi
cleanup() { "${RUN_AS[@]}" "$PGBIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT

"${RUN_AS[@]}" "$PGBIN/initdb" -D "$WORK/data" -U postgres -A trust >/dev/null
"${RUN_AS[@]}" "$PGBIN/pg_ctl" -D "$WORK/data" -o "-p $PORT -k $WORK -c listen_addresses=127.0.0.1" -l "$WORK/log" -w start >/dev/null

PSQL=(psql -v ON_ERROR_STOP=1 -q -h 127.0.0.1 -p "$PORT" -U postgres -d postgres)
"${PSQL[@]}" -f "$ROOT/supabase/tests/supabase-shim.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do "${PSQL[@]}" -f "$f"; done
"${PSQL[@]}" -f "$ROOT/supabase/seed.sql"

export TEST_DATABASE_URL="postgres://postgres@127.0.0.1:$PORT/postgres"
if [ "${1:-}" = "--shell" ]; then
  echo "Database ready at $TEST_DATABASE_URL (Ctrl+D to stop)"; "${PSQL[@]}"; exit 0
fi
cd "$ROOT/apps/api" && pnpm exec vitest run --config vitest.db.config.ts

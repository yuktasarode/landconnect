#!/usr/bin/env bash
# Applies every migration to a throwaway local Postgres and runs the role/RLS
# tests in supabase/tests. Needs `initdb`, `pg_ctl` and `psql` on PATH.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${TEST_DB_PORT:-54329}"
DATA="$(mktemp -d)"
LOG="$DATA/server.log"

cleanup() { pg_ctl -D "$DATA/pg" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DATA"; }
trap cleanup EXIT

initdb -D "$DATA/pg" -U postgres -A trust >/dev/null
pg_ctl -D "$DATA/pg" -o "-p $PORT -k '' -c listen_addresses=127.0.0.1" -l "$LOG" -w start >/dev/null

PSQL=(psql -h 127.0.0.1 -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)

"${PSQL[@]}" -f "$ROOT/supabase/tests/00_supabase_stub.sql"
for migration in "$ROOT"/supabase/migrations/*.sql; do
  "${PSQL[@]}" -f "$migration" >/dev/null 2>"$DATA/migrate.err" || { echo "Migration failed: $migration"; cat "$DATA/migrate.err"; exit 1; }
done

status=0
for test in "$ROOT"/supabase/tests/*.test.sql; do
  echo "▶ $(basename "$test")"
  if ! output="$("${PSQL[@]}" -f "$test" 2>&1)"; then status=1; fi
  echo "$output" | sed -n 's/.*NOTICE:  PASS: /  ✓ /p'
  echo "$output" | grep -E 'ERROR|FAIL' | sed 's/^/  ✗ /' || true
done

[ "$status" -eq 0 ] && echo "All database role tests passed." || echo "Database role tests FAILED."
exit "$status"

#!/usr/bin/env bash
# Applies every migration to a throwaway local Postgres and runs the database
# tests in supabase/tests (role matrix, role flows, seed). Each test file gets a
# fresh copy of the migrated database. Needs `initdb`, `pg_ctl`, `psql`, `createdb`.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${TEST_DB_PORT:-54329}"
DATA="$(mktemp -d)"

cleanup() { pg_ctl -D "$DATA/pg" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DATA"; }
trap cleanup EXIT

initdb -D "$DATA/pg" -U postgres -A trust >/dev/null
pg_ctl -D "$DATA/pg" -o "-p $PORT -k '' -c listen_addresses=127.0.0.1" -l "$DATA/server.log" -w start >/dev/null

CONN=(-h 127.0.0.1 -p "$PORT" -U postgres)
psql_db() { local db="$1"; shift; psql "${CONN[@]}" -d "$db" -v ON_ERROR_STOP=1 -q "$@"; }

createdb "${CONN[@]}" lc_template
psql_db lc_template -f "$ROOT/supabase/tests/00_supabase_stub.sql" 2>/dev/null
for migration in "$ROOT"/supabase/migrations/*.sql; do
  psql_db lc_template -f "$migration" >/dev/null 2>"$DATA/migrate.err" || { echo "Migration failed: $(basename "$migration")"; cat "$DATA/migrate.err"; exit 1; }
done
# Apply the seed a second time: it must be idempotent (seed.test.sql checks the counts).
for seed in "$ROOT"/supabase/migrations/*seed*.sql; do psql_db lc_template -f "$seed" >/dev/null; done

status=0
i=0
for test in "$ROOT"/supabase/tests/*.test.sql; do
  i=$((i + 1))
  createdb "${CONN[@]}" -T lc_template "lc_test_$i"
  echo
  echo "▶ $(basename "$test")"
  if ! output="$(psql_db "lc_test_$i" -f "$test" 2>&1)"; then status=1; fi
  echo "$output" | sed -e 's/^psql:[^ ]* NOTICE:  PASS: /  ✓ /' -e 's/^NOTICE:  PASS: /  ✓ /' -e 's/^psql:[^ ]* ERROR:  /  ✗ /'
done

echo
[ "$status" -eq 0 ] && echo "All database tests passed." || echo "Database tests FAILED."
exit "$status"

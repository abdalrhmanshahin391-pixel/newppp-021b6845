#!/usr/bin/env bash
# Tests the finished words stops' rules against a plain Postgres 16: a small stub, the real migration
# (twice: it must be safe to repeat), then the checks. Needs psql and the usual PGHOST / PGPORT /
# PGUSER / PGPASSWORD; uses (and recreates) the database "path_progress_test".
set -euo pipefail
cd "$(dirname "$0")/.."

DB="${PATH_PROGRESS_TEST_DB:-path_progress_test}"
psql -v ON_ERROR_STOP=1 -q -d postgres -c "drop database if exists ${DB}" -c "create database ${DB}"
run() { psql -v ON_ERROR_STOP=1 -q -d "${DB}" "$@"; }

run -f supabase/tests/news/00_supabase_stub.sql
run -f supabase/tests/path-progress/00_stub.sql
run -f supabase/migrations/20261227100000_path_words_progress.sql
run -f supabase/migrations/20261227100000_path_words_progress.sql
run -c "grant usage on schema public, auth to authenticated, anon;"
run -o /dev/null -f supabase/tests/path-progress/10_test.sql
echo "finished words stops: all checks passed"

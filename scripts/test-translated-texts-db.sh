#!/usr/bin/env bash
# Tests the saved translations' rules against a plain Postgres 16: a small stub, the real migration
# (twice: it must be safe to repeat), then the checks. Needs psql and the usual PGHOST / PGPORT /
# PGUSER / PGPASSWORD; uses (and recreates) the database "translated_texts_test".
set -euo pipefail
cd "$(dirname "$0")/.."

DB="${TRANSLATED_TEXTS_TEST_DB:-translated_texts_test}"
psql -v ON_ERROR_STOP=1 -q -d postgres -c "drop database if exists ${DB}" -c "create database ${DB}"
run() { psql -v ON_ERROR_STOP=1 -q -d "${DB}" "$@"; }

run -f supabase/tests/news/00_supabase_stub.sql
run -f supabase/tests/translated-texts/00_stub.sql
run -f supabase/migrations/20261228170000_translated_texts.sql
run -f supabase/migrations/20261228170000_translated_texts.sql
run -c "grant usage on schema public, auth to authenticated, anon, service_role;"
run -o /dev/null -f supabase/tests/translated-texts/10_test.sql
echo "saved translations: all checks passed"

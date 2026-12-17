#!/usr/bin/env bash
# Tests the news inbox database rules against a plain Postgres 16: a small stub of the Supabase
# parts they rely on, then the real migration file, then the checks. Needs psql and the usual
# PGHOST / PGPORT / PGUSER / PGPASSWORD; uses (and recreates) the database "news_test".
set -euo pipefail
cd "$(dirname "$0")/.."

DB="${NEWS_TEST_DB:-news_test}"
psql -v ON_ERROR_STOP=1 -q -d postgres -c "drop database if exists ${DB}" -c "create database ${DB}"
run() { psql -v ON_ERROR_STOP=1 -q -d "${DB}" "$@"; }

run -f supabase/tests/news/00_supabase_stub.sql
run -f drizzle/migrations/0041_site_news_inbox.sql
# Supabase gives these schema rights; the migration's grants and row level security decide the rest.
run -c "grant usage on schema public, auth, storage to authenticated, anon;
        grant select, insert, delete on storage.objects to authenticated;"
run -f supabase/tests/news/10_news_rules_test.sql
run -f supabase/tests/news/20_command_policies_test.sql
echo "news inbox database rules: all checks passed"

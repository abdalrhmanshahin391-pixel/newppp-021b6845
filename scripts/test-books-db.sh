#!/usr/bin/env bash
# Tests the library database rules (phase 1 and on) against a plain Postgres 16 with pgTAP: a
# small stub of the Supabase parts they rely on, the real library migrations, then the checks.
# Needs psql, pgTAP installed on the server, and the usual PGHOST / PGPORT / PGUSER /
# PGPASSWORD; uses (and recreates) the database "books_test".
set -euo pipefail
cd "$(dirname "$0")/.."

DB="${BOOKS_TEST_DB:-books_test}"
psql -v ON_ERROR_STOP=1 -q -d postgres -c "drop database if exists ${DB}" -c "create database ${DB}"
run() { psql -v ON_ERROR_STOP=1 -q -X -d "${DB}" "$@"; }

run -f supabase/tests/study/00_supabase_stub.sql
run -f supabase/tests/books/00_books_stub.sql
STARTER=supabase/migrations/20261117120000_books_starter_library.sql
GERMAN=supabase/migrations/20261212180000_books_german_library.sql
FRENCH=supabase/migrations/20261225150000_books_french_library.sql
SPANISH=supabase/migrations/20261225223000_books_spanish_library.sql
ARMENIAN=supabase/migrations/20261227150000_books_armenian_library.sql
JAPANESE=supabase/migrations/20261228150000_books_japanese_library.sql
KOREAN=supabase/migrations/20261229150000_books_korean_library.sql
GERMAN_MEDICAL=supabase/migrations/20261216190000_books_german_medical.sql
GERMAN_VOCAB=supabase/migrations/20261221100000_books_german_vocab.sql
STORE=supabase/migrations/20261222100000_book_store.sql
USER_BOOKS=supabase/migrations/20261118130000_books_user_library.sql
for migration in supabase/migrations/*books*.sql; do
  # The starter shelf is data, not rules: it goes in after the rule tests, which count books.
  [ "${migration}" = "${STARTER}" ] && continue
  [ "${migration}" = "${GERMAN}" ] && continue
  [ "${migration}" = "${GERMAN_MEDICAL}" ] && continue
  [ "${migration}" = "${FRENCH}" ] && continue
  [ "${migration}" = "${SPANISH}" ] && continue
  [ "${migration}" = "${ARMENIAN}" ] && continue
  [ "${migration}" = "${JAPANESE}" ] && continue
  [ "${migration}" = "${KOREAN}" ] && continue
  [ "${migration}" = "${GERMAN_VOCAB}" ] && continue
  # The section of books for sale starts with two books of the vocabulary shelf: after it.
  [ "${migration}" = "${STORE}" ] && continue
  # This migration sets explicit API privileges; apply it after the legacy stub grants.
  [ "${migration}" = "${USER_BOOKS}" ] && continue
  run -f "${migration}"
  # Every library migration must be safe to run twice.
  run -f "${migration}"
done
# Supabase gives these table rights to visitors and signed-in users; row level security decides.
run -c "grant usage on schema public, auth, storage to anon, authenticated;
        grant select, insert, update, delete on all tables in schema public to anon, authenticated;
        grant select on storage.objects to anon, authenticated;
        grant insert, update, delete on storage.objects to authenticated;"
for test in supabase/tests/books/[1-7]*_test.sql; do
  echo "== ${test}"
  run -f "${test}"
done
# The starter shelf (20 books), run twice like the others, then its own checks.
run -f "${STARTER}"
run -f "${STARTER}"
echo "== supabase/tests/books/80_books_starter_library_test.sql"
run -f supabase/tests/books/80_books_starter_library_test.sql
# The German shelf (20 graded readers) goes in after the English one, run twice, then its checks.
run -f "${GERMAN}"
run -f "${GERMAN}"
echo "== supabase/tests/books/85_books_german_library_test.sql"
run -f supabase/tests/books/85_books_german_library_test.sql
# The German medical shelf (37 Wikibooks), run twice, then its checks.
run -f "${GERMAN_MEDICAL}"
run -f "${GERMAN_MEDICAL}"
echo "== supabase/tests/books/86_books_german_medical_test.sql"
run -f supabase/tests/books/86_books_german_medical_test.sql
# The vocabulary shelf (3 word books) goes in last, run twice, then its checks.
run -f "${GERMAN_VOCAB}"
run -f "${GERMAN_VOCAB}"
echo "== supabase/tests/books/87_books_german_vocab_test.sql"
run -f supabase/tests/books/87_books_german_vocab_test.sql
# Uzywa's own books for sale (the site's server has its own role there), run twice, then its checks.
run -c "do \$\$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if; end \$\$"
run -f "${STORE}"
run -f "${STORE}"
echo "== supabase/tests/books/88_books_store_test.sql"
run -f supabase/tests/books/88_books_store_test.sql
# The French shelf (30 graded story books), run twice, then its checks.
run -f "${FRENCH}"
run -f "${FRENCH}"
echo "== supabase/tests/books/89_books_french_library_test.sql"
run -f supabase/tests/books/89_books_french_library_test.sql
# The Spanish shelf (30 graded story books), run twice, then its checks.
run -f "${SPANISH}"
run -f "${SPANISH}"
echo "== supabase/tests/books/89b_books_spanish_library_test.sql"
run -f supabase/tests/books/89b_books_spanish_library_test.sql
# The Armenian shelf (30 graded story books), run twice, then its checks.
run -f "${ARMENIAN}"
run -f "${ARMENIAN}"
echo "== supabase/tests/books/89c_books_armenian_library_test.sql"
run -f supabase/tests/books/89c_books_armenian_library_test.sql
# The Japanese shelf (30 graded story books), run twice, then its checks.
run -f "${JAPANESE}"
run -f "${JAPANESE}"
echo "== supabase/tests/books/89d_books_japanese_library_test.sql"
run -f supabase/tests/books/89d_books_japanese_library_test.sql
# The Korean shelf (30 graded story books), run twice, then its checks.
run -f "${KOREAN}"
run -f "${KOREAN}"
echo "== supabase/tests/books/89e_books_korean_library_test.sql"
run -f supabase/tests/books/89e_books_korean_library_test.sql

echo "== supabase/tests/books/90_books_user_library_test.sql"
run -f "${USER_BOOKS}"
run -f "${USER_BOOKS}"
run -f supabase/tests/books/90_books_user_library_test.sql
bash scripts/test-user-books-concurrency.sh "${DB}"
echo "== read-only user-books deployment checks"
checks="$(run -At -f supabase/checks/user-books.sql)"
printf '%s\n' "$checks"
if [ "$(printf '%s\n' "$checks" | grep -c '|t$')" -ne 31 ]; then
  echo "Expected all 31 user-books deployment checks to be true" >&2
  exit 1
fi
echo "== supabase/tests/books/95_guest_catalog_access.sql"
run -f supabase/tests/books/95_guest_catalog_access.sql

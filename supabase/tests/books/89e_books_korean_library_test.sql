-- Library: the Korean shelf of 30 graded story books (migration 20261229150000), added after the
-- other shelves. The runner applied it twice, so the counts below also prove it is safe to run
-- again (pgTAP). Runs from the repository root (the runner's directory).
\set ON_ERROR_STOP on
begin;
select no_plan();

-- ---- what was added -------------------------------------------------------------------------
select is((select count(*)::int from public.books where language = 'ko'), 30, 'thirty Korean books, run twice');
select is((select count(distinct cover_path)::int from public.books where cover_path like '/book-covers/ko-%'), 30,
  'each with its own cover');
select is((select count(*)::int from public.books
  where language = 'ko' and status = 'published' and rights_checked
    and file_path = '/starter-books/' || substr(cover_path, 14, length(cover_path) - 18) || '.pdf'), 30,
  'all published, rights-checked, each with the PDF that has its cover''s name');
select is((select count(*)::int from public.books where language = 'ko' and (pages is null or pages < 9)), 0,
  'every one has its page count');
select is((select count(*)::int from public.books b where language = 'ko'
  and not exists (select 1 from public.book_categories c where c.id = b.category_id)), 0, 'every book has its category');
select is((select count(*)::int from public.book_categories where name_en in
  ('Easy Readers', 'Wisdom & Strategy', 'Classic Novels', 'Mystery & Detective', 'Gothic & Horror', 'Adventure & Sci-Fi', 'Fantasy & Fairy Tales')), 7,
  'the shelves that were there are reused, not doubled');
select is((select category_id from public.books where title = '폐교의 피아노'),
  (select category_id from public.books where title = 'Dracula'), 'Korean and English gothic books share a shelf');
select is((select string_agg(level || ' ' || n, ', ' order by level) from
  (select level, count(*) n from public.books where language = 'ko' group by level) l),
  'A1 8, A2 9, B1 8, B2 5', 'levels A1 to B2');
select is((select count(*)::int from public.books where language = 'de'
  and cover_path not like '/book-covers/de-med-%' and cover_path not like '/book-covers/de-woerter-%'), 20,
  'the German graded readers are untouched');
select is((select count(*)::int from public.books where language = 'fr' and cover_path like '/book-covers/fr-%'), 30,
  'and so are the thirty French books');
select is((select count(*)::int from public.books where language = 'es' and cover_path like '/book-covers/es-%'), 30,
  'and the thirty Spanish ones');
select is((select count(*)::int from public.books where language = 'hy' and cover_path like '/book-covers/hy-%'), 30,
  'and the thirty Armenian ones');
select is((select count(*)::int from public.books where language = 'ja' and cover_path like '/book-covers/ja-%'), 30,
  'and the thirty Japanese ones');
select ok((select import_key = public.book_key(title) || '|' || public.book_key(author) from public.books where title = '흥부와 놀부'),
  'the import key is the one the CSV import makes');

-- ---- who sees what ----------------------------------------------------------------------------
select is(test_value(null, $$select to_jsonb(count(*)) from public.books where language = 'ko'$$)::int, 30,
  'a visitor sees all thirty');
select is(test_value(null, $$select public.books_browse(p_languages => '{ko}')$$) -> 'total', '30'::jsonb,
  'the Korean filter finds them');
select is(test_value(null, $$select public.books_browse(p_languages => '{ko}', p_levels => '{A1}')$$) -> 'total', '8'::jsonb,
  'with the level too');
select is(test_value(null, $$select public.books_browse(p_query => '흥부와 놀부')$$) -> 'total', '1'::jsonb,
  'the Korean title finds a book');
select is(test_value(null, $$select public.books_browse(p_query => '이효석')$$) -> 'total', '1'::jsonb,
  'the author finds his book');
select is(test_value(null, $$select public.books_browse(p_query => 'سوق العفاريت')$$) -> 'total', '1'::jsonb,
  'and so does its Arabic title');
-- The discover page sends at most 24 books of a shelf, of every language together, and Easy Readers
-- now has more. The page fills such a shelf from one list of the learner's language (48 at most):
-- all thirty must fit in it.
select is(jsonb_array_length(test_value(null, $$select public.books_browse(p_languages => '{ko}', p_limit => 48)$$) -> 'items'), 30,
  'one list of the language holds every Korean book');

-- ---- an admin who already has one of the books ----------------------------------------------------
delete from public.books where title = '하나도 안 매워요!';
insert into public.books (title, author, status, rights_checked)
values ('하나도 안 매워요! ', 'uzywa', 'draft', false);
\i supabase/migrations/20261229150000_books_korean_library.sql
select is((select count(*)::int from public.books where public.book_key(title) = public.book_key('하나도 안 매워요!')), 1,
  'a book that is already there is not added again');
select is((select status from public.books where public.book_key(title) = public.book_key('하나도 안 매워요!')), 'draft',
  'and it is left as the admin has it');
select is((select count(*)::int from public.books where language = 'ko'), 29,
  'twenty-nine from the shelf (the admin''s own copy is not marked Korean)');

select * from finish(true);
rollback;

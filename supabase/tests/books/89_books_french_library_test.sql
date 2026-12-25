-- Library: the French shelf of 30 graded story books (migration 20261225150000), added after the
-- other shelves. The runner applied it twice, so the counts below also prove it is safe to run
-- again (pgTAP). Runs from the repository root (the runner's directory).
\set ON_ERROR_STOP on
begin;
select no_plan();

-- ---- what was added -------------------------------------------------------------------------
select is((select count(*)::int from public.books where language = 'fr'), 30, 'thirty French books, run twice');
select is((select count(distinct cover_path)::int from public.books where cover_path like '/book-covers/fr-%'), 30,
  'each with its own cover');
select is((select count(*)::int from public.books
  where language = 'fr' and status = 'published' and rights_checked
    and file_path = '/starter-books/' || substr(cover_path, 14, length(cover_path) - 18) || '.pdf'), 30,
  'all published, rights-checked, each with the PDF that has its cover''s name');
select is((select count(*)::int from public.books where language = 'fr' and (pages is null or pages < 9)), 0,
  'every one has its page count');
select is((select count(*)::int from public.books b where language = 'fr'
  and not exists (select 1 from public.book_categories c where c.id = b.category_id)), 0, 'every book has its category');
select is((select count(*)::int from public.book_categories where name_en in
  ('Easy Readers', 'Wisdom & Strategy', 'Classic Novels', 'Mystery & Detective', 'Gothic & Horror', 'Adventure & Sci-Fi', 'Fantasy & Fairy Tales')), 7,
  'the shelves that were there are reused, not doubled');
select is((select category_id from public.books where title = 'Le Horla et autres récits'),
  (select category_id from public.books where title = 'Dracula'), 'French and English gothic books share a shelf');
select is((select string_agg(level || ' ' || n, ', ' order by level) from
  (select level, count(*) n from public.books where language = 'fr' group by level) l),
  'A1 8, A2 9, B1 8, B2 5', 'levels A1 to B2');
select is((select count(*)::int from public.books where language = 'de'
  and cover_path not like '/book-covers/de-med-%' and cover_path not like '/book-covers/de-woerter-%'), 20,
  'the German graded readers are untouched');
select ok((select import_key = public.book_key(title) || '|' || public.book_key(author) from public.books where title = 'Le carnet du chef'),
  'the import key is the one the CSV import makes');

-- ---- who sees what ----------------------------------------------------------------------------
select is(test_value(null, $$select to_jsonb(count(*)) from public.books where language = 'fr'$$)::int, 30,
  'a visitor sees all thirty');
select is(test_value(null, $$select public.books_browse(p_languages => '{fr}')$$) -> 'total', '30'::jsonb,
  'the French filter finds them');
select is(test_value(null, $$select public.books_browse(p_languages => '{fr}', p_levels => '{A1}')$$) -> 'total', '8'::jsonb,
  'with the level too');
select is(test_value(null, $$select public.books_browse(p_query => 'gateau')$$) -> 'total', '1'::jsonb,
  'the French title finds a book, typed with no accent');
select is(test_value(null, $$select public.books_browse(p_query => 'homme temps')$$) -> 'total', '1'::jsonb,
  'and a word after an apostrophe');
select is(test_value(null, $$select public.books_browse(p_query => 'علي بابا')$$) -> 'total', '1'::jsonb,
  'and so does its Arabic title');
-- The discover page sends a shelf's books of every language and keeps the learner's own: at the
-- number the page asks for (24), no French book is cut from its shelf.
select is((select count(*)::int
  from jsonb_array_elements(test_value(null, $$select public.books_discover('s', null, 24)$$) -> 'categories') c,
       jsonb_array_elements_text(c -> 'ids') i
  join public.books b on b.id = i::uuid
  where b.language = 'fr'), 30, 'every French book is on its shelf of the discover page');

-- ---- an admin who already has one of the books ----------------------------------------------------
delete from public.books where title = 'Le gâteau de Léo';
insert into public.books (title, author, status, rights_checked)
values ('LE GÂTEAU DE LÉO ', 'uzywa', 'draft', false);
\i supabase/migrations/20261225150000_books_french_library.sql
select is((select count(*)::int from public.books where public.book_key(title) = public.book_key('Le gâteau de Léo')), 1,
  'a book that is already there is not added again');
select is((select status from public.books where public.book_key(title) = public.book_key('Le gâteau de Léo')), 'draft',
  'and it is left as the admin has it');
select is((select count(*)::int from public.books where language = 'fr'), 29,
  'twenty-nine from the shelf (the admin''s own copy is not marked French)');

select * from finish(true);
rollback;

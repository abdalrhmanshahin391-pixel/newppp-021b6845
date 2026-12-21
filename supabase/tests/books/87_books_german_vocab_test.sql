-- Library: the vocabulary shelf «كتب للمعاني» of three German word books (migration
-- 20261221100000), added after the other shelves. The runner applied it twice, so the counts below
-- also prove it is safe to run again (pgTAP). Runs from the repository root.
\set ON_ERROR_STOP on
begin;
select no_plan();

-- ---- what was added -------------------------------------------------------------------------
select is((select count(*)::int from public.books where cover_path like '/book-covers/de-woerter-%'), 3,
  'three word books, run twice');
select is((select count(*)::int from public.books
  where cover_path like '/book-covers/de-woerter-%' and language = 'de' and status = 'published' and rights_checked
    and file_path = '/starter-books/' || substr(cover_path, 14, length(cover_path) - 18) || '.pdf'), 3,
  'all German, published, rights-checked, each with the PDF that has its cover''s name');
select is((select count(*)::int from public.books where cover_path like '/book-covers/de-woerter-%' and (pages is null or pages < 60)), 0,
  'every one is a long book with its page count');
select is((select count(*)::int from public.book_categories where name_ar = 'كتب للمعاني'), 1,
  'one new category, «كتب للمعاني», added once');
select is((select count(distinct category_id)::int from public.books where cover_path like '/book-covers/de-woerter-%'), 1,
  'all on that one shelf');
select is((select category_id from public.books where title = 'Wörter für die Arbeit'),
  (select id from public.book_categories where name_ar = 'كتب للمعاني'), 'the work book sits on the new shelf');
select ok((select import_key = public.book_key(title) || '|' || public.book_key(author) from public.books
  where title = 'Wörter für jeden Tag'), 'the import key is the one the CSV import makes');
select is((select count(*)::int from public.books where cover_path like '/book-covers/de-med-%'), 37,
  'the medical shelf is untouched');
select is((select count(*)::int from public.books where language = 'de'
  and cover_path not like '/book-covers/de-med-%' and cover_path not like '/book-covers/de-woerter-%'), 20,
  'the German graded readers are untouched');

-- ---- who sees what ----------------------------------------------------------------------------
select is(test_value(null, $$select to_jsonb(count(*)) from public.books where cover_path like '/book-covers/de-woerter-%'$$)::int, 3,
  'a visitor sees all three');
select is(test_value(null, $$select public.books_browse(p_query => 'Kennenlernen')$$) -> 'total', '1'::jsonb,
  'the German title finds the dating book');

-- ---- an admin who already has one of the books ----------------------------------------------------
delete from public.books where title = 'Wörter für jeden Tag';
insert into public.books (title, author, status, rights_checked)
values ('WÖRTER FÜR JEDEN TAG ', 'uzywa', 'draft', false);
\i supabase/migrations/20261221100000_books_german_vocab.sql
select is((select count(*)::int from public.books where public.book_key(title) = public.book_key('Wörter für jeden Tag')), 1,
  'a book that is already there is not added again');
select is((select status from public.books where public.book_key(title) = public.book_key('Wörter für jeden Tag')), 'draft',
  'and it is left as the admin has it');
select is((select count(*)::int from public.books where cover_path like '/book-covers/de-woerter-%'), 2,
  'two from the shelf (the admin''s own copy has no cover)');

select * from finish(true);
rollback;

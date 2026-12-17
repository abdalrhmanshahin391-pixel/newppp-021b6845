-- Library: the German medical shelf of 37 Wikibooks (migration 20261216190000), added after the
-- English starter shelf and the German graded readers. The runner applied it twice, so the counts
-- below also prove it is safe to run again (pgTAP). Runs from the repository root.
\set ON_ERROR_STOP on
begin;
select no_plan();

-- ---- what was added -------------------------------------------------------------------------
select is((select count(*)::int from public.books where cover_path like '/book-covers/de-med-%'), 37,
  'thirty-seven medical books, run twice');
select is((select count(distinct cover_path)::int from public.books where cover_path like '/book-covers/de-med-%'), 37,
  'each with its own cover');
select is((select count(*)::int from public.books
  where cover_path like '/book-covers/de-med-%' and language = 'de' and status = 'published' and rights_checked
    and file_path = '/starter-books/' || substr(cover_path, 14, length(cover_path) - 18) || '.pdf'), 37,
  'all German, published, rights-checked, each with the PDF that has its cover''s name');
select is((select count(*)::int from public.books where cover_path like '/book-covers/de-med-%' and (pages is null or pages < 1)), 0,
  'every one has its page count');
select is((select count(*)::int from public.book_categories where name_ar = 'كتب طبية ألمانية'), 1,
  'one new category, «كتب طبية ألمانية», added once');
select is((select count(distinct category_id)::int from public.books where cover_path like '/book-covers/de-med-%'), 1,
  'all on that one shelf');
select is((select category_id from public.books where title = 'Lunge'),
  (select id from public.book_categories where name_ar = 'كتب طبية ألمانية'), 'a book sits on the medical shelf');
select is((select count(*)::int from public.books where cover_path like '/book-covers/de-med-%'
  and (description not like '%Wikibooks%' or description not like '%CC BY-SA 4.0%')), 0,
  'every description names the source and the licence');
select is((select string_agg(level, ',' order by level) from (select distinct level from public.books
  where cover_path like '/book-covers/de-med-%') l), 'B1,B2,C1', 'levels B1 to C1');
select ok((select import_key = public.book_key(title) || '|' || public.book_key(author) from public.books where title = 'Pathologie'),
  'the import key is the one the CSV import makes');
select is((select count(*)::int from public.books where language = 'de' and cover_path not like '/book-covers/de-med-%'), 20,
  'the German graded readers are untouched');
select is((select count(*)::int from public.books where language = 'en' and cover_path like '/book-covers/%'), 20,
  'the English starter shelf is untouched');

-- ---- who sees what ----------------------------------------------------------------------------
select is(test_value(null, $$select to_jsonb(count(*)) from public.books where cover_path like '/book-covers/de-med-%'$$)::int, 37,
  'a visitor sees all thirty-seven');
select is(test_value(null, $$select public.books_browse(p_query => 'Elektrokardiographie')$$) -> 'total', '1'::jsonb,
  'the German title finds a book');

-- ---- an admin who already has one of the books ----------------------------------------------------
delete from public.books where title = 'Niere';
insert into public.books (title, author, status, rights_checked)
values ('NIERE ', 'wikibooks-autorinnen und -autoren', 'draft', false);
\i supabase/migrations/20261216190000_books_german_medical.sql
select is((select count(*)::int from public.books where public.book_key(title) = public.book_key('Niere')), 1,
  'a book that is already there is not added again');
select is((select status from public.books where public.book_key(title) = public.book_key('Niere')), 'draft',
  'and it is left as the admin has it');
select is((select count(*)::int from public.books where cover_path like '/book-covers/de-med-%'), 36,
  'thirty-six from the shelf (the admin''s own copy has no cover)');

select * from finish(true);
rollback;

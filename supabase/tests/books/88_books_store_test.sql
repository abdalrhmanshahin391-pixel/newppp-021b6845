-- Library: Uzywa's own books, sold one by one (migration 20261222130000). The runner applied it
-- twice after the vocabulary shelf (pgTAP). Runs from the repository root.
\set ON_ERROR_STOP on
begin;
select no_plan();

insert into auth.users (id) values
  ('88000000-0000-0000-0000-000000000001'),
  ('88000000-0000-0000-0000-000000000002'),
  ('88000000-0000-0000-0000-000000000003'),
  ('88000000-0000-0000-0000-000000000004');
insert into public.user_roles (user_id, role) values ('88000000-0000-0000-0000-000000000001', 'admin');
-- The subscribers rule of the real site (20261218190000), as a stand-in: user 3 subscribes.
create or replace function public.service_access(p_user uuid) returns boolean language sql stable as
  $$ select p_user = '88000000-0000-0000-0000-000000000003' $$;
\set boss '\'88000000-0000-0000-0000-000000000001\''
\set buyer '\'88000000-0000-0000-0000-000000000002\''
\set subscriber '\'88000000-0000-0000-0000-000000000003\''
\set visitor '\'88000000-0000-0000-0000-000000000004\''
create temp table t as select
  (select id from public.books where cover_path = '/book-covers/de-woerter-alltag.webp') as daily,
  (select id from public.books where cover_path = '/book-covers/de-woerter-arbeit.webp') as work;
grant select on t to anon, authenticated;

-- ---- the start: two books, open, no price ------------------------------------------------------
select is((select count(*)::int from public.book_products), 2, 'two books in the section, run twice');
select is((select count(*)::int from public.book_products where locked or price_cents is not null), 0,
  'nothing is locked and no price was made up');
select is(jsonb_array_length(test_value(null, 'select public.book_store()')), 2, 'a visitor sees the section');
select is(test_value(null, 'select public.book_store()') #>> '{0,book,title}', 'Wörter für jeden Tag', 'in its order, with the book itself');
select is(test_value(:subscriber, 'select to_jsonb(public.my_book_state(daily)) from t') #>> '{}', 'open', 'not locked: a subscriber reads it as before');
select is(test_value(:visitor, 'select to_jsonb(public.my_book_state(daily)) from t') #>> '{}', 'subscribe', 'not locked: the library''s own rule for the others');
select is(test_value(null, 'select to_jsonb(''x''::text)') #>> '{}', 'x', 'the visitor helper works');
select is(public.book_can_buy(:buyer, 'woerter_alltag'), 'closed', 'an open book is not sold');

-- ---- the admin's switch --------------------------------------------------------------------------
select throws_ok(format('select public.test_as(%L, %L)', :subscriber, 'select public.book_store_save((select daily from t), 900, true, true)'),
  '42501', null, 'only an admin changes the section');
select throws_ok(format('select public.test_as(%L, %L)', :boss, 'select public.book_store_save((select daily from t), null, true, true)'),
  'P0001', 'book_store_needs_price', 'no lock without a price');
select test_as(:boss, 'select public.book_store_save((select daily from t), 900, true, true)');
select is((select price_cents::text || slug from public.book_products where locked), '900woerter_alltag', 'locked with its price, the slug kept');
select is(test_value(:subscriber, 'select to_jsonb(public.my_book_state(daily)) from t') #>> '{}', 'buy', 'locked: a subscription is not enough');
select is(test_value(:boss, 'select to_jsonb(public.my_book_state(daily)) from t') #>> '{}', 'open', 'an admin still opens it');
select is(test_value(:subscriber, 'select to_jsonb(public.my_book_state(work)) from t') #>> '{}', 'open', 'the other book is as it was');

-- ---- buying ----------------------------------------------------------------------------------------
select is(public.book_can_buy(:buyer, 'woerter_alltag'), 'ok', 'now it can be bought');
select is(public.book_purchase_grant(:buyer, 'woerter_alltag', 'pay_test_1', 'sandbox') ->> 'granted', 'true', 'a test payment is recorded');
select is(public.book_state(:buyer, (select daily from t)), 'buy', 'but only live money opens a book');
select is(public.book_purchase_grant(:buyer, 'woerter_alltag', 'pay_live_1', 'live') ->> 'granted', 'true', 'a live payment');
select is(public.book_purchase_grant(:buyer, 'woerter_alltag', 'pay_live_1', 'live') ->> 'granted', 'false', 'the same payment twice counts once');
select is(test_value(:buyer, 'select to_jsonb(public.my_book_state(daily)) from t') #>> '{}', 'open', 'the buyer opens it, without a subscription');
select is(test_value(:buyer, 'select public.book_store()') #>> '{0,owned}', 'true', 'and the section says it is theirs');
select is(test_value(:subscriber, 'select public.book_store()') #>> '{0,owned}', 'false', 'only theirs');
select is(public.book_can_buy(:buyer, 'woerter_alltag'), 'owned', 'nobody pays twice');
select throws_ok(format('select public.test_as(%L, %L)', :visitor, 'select public.book_purchase_grant(auth.uid(), ''woerter_alltag'', ''pay_x'', ''live'')'),
  '42501', null, 'a learner cannot give themselves a book');
select throws_ok(format('select public.test_as(%L, %L)', :visitor, 'select count(*) from public.book_purchases'),
  '42501', null, 'or read who bought what');

-- ---- files in the private buckets follow the same lock --------------------------------------------
drop policy if exists "readers open published book files" on storage.objects;
create policy "readers open published book files" on storage.objects for select to authenticated
  using (bucket_id = 'book-files' and public.service_access((select auth.uid())));
update public.books set file_path = 'daily/book.pdf' where id = (select daily from t);
update public.books set file_path = 'work/book.pdf' where id = (select work from t);
insert into storage.objects (bucket_id, name) values ('book-files', 'daily/book.pdf'), ('book-files', 'work/book.pdf'), ('book-files', 'free/book.pdf');
\set files '\'select coalesce(jsonb_agg(name order by name), \'\'[]\'\') from storage.objects where bucket_id = \'\'book-files\'\' and name like \'\'%/book.pdf\'\'\''
select is(test_value(:subscriber, :files)::text, '["free/book.pdf", "work/book.pdf"]', 'a subscriber: all but the locked one');
select is(test_value(:buyer, :files)::text, '["daily/book.pdf"]', 'the buyer: the book they bought');
select is(test_value(:visitor, :files)::text, '[]', 'no subscription and no purchase: none');
select is(jsonb_array_length(test_value(:boss, :files)), 3, 'an admin: all');

-- ---- leaving the section ----------------------------------------------------------------------------
select test_as(:boss, 'select public.book_store_save((select daily from t), 900, true, false)');
select is(jsonb_array_length(test_value(null, 'select public.book_store()')), 1, 'a hidden book leaves the section');
select is(public.book_state(:buyer, (select daily from t)), 'open', 'its buyer keeps it');
delete from public.books where id = (select daily from t);
select is((select count(*)::int from public.book_purchases where slug = 'woerter_alltag'), 2, 'the sales outlive the book');

select * from finish(true);
rollback;

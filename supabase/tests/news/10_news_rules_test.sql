-- News inbox: the database rules, tested against the real migration (run by
-- scripts/test-news-db.sh after the stub and the migration). Any failed check stops with an error.
-- Users: A admin, L and M learners, X a locked account.

\set ON_ERROR_STOP on

create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if;
  raise notice 'ok: %', what;
end $$;

create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', uid, true);
end $$;

-- The welcome pair is in place and published.
select pg_temp.check(
  (select count(*) = 2 from public.site_news where kind = 'welcome' and status = 'published'),
  'two published welcome messages');
select pg_temp.check(
  (select bool_and(char_length(title_ar) > 0 and char_length(title_en) > 0 and art is not null)
   from public.site_news where kind = 'welcome'),
  'welcome messages have Arabic, English and Emith');

-- Running the migration again changes nothing (safe to re-apply).
\ir ../../../drizzle/migrations/0041_site_news_inbox.sql
select pg_temp.check((select count(*) = 2 from public.site_news), 're-running keeps two rows');

insert into public.user_roles values ('a0000000-0000-4000-8000-000000000000', 'admin');
insert into public.locked_accounts values ('d0000000-0000-4000-8000-000000000000');
insert into public.site_news (id, kind, title_en, status, published_at) values
  ('70000000-0000-4000-8000-000000000001', 'news', 'Published news', 'published', now()),
  ('70000000-0000-4000-8000-000000000002', 'update', 'A draft', 'draft', null);
insert into public.site_news (id, kind, title_en, status, published_at, image_path) values
  ('70000000-0000-4000-8000-000000000003', 'news', 'With picture', 'published', now(), 'n/pic.webp'),
  ('70000000-0000-4000-8000-000000000004', 'news', 'Draft picture', 'draft', null, 'n/draft.webp');
insert into storage.objects (bucket_id, name) values
  ('site-news', 'n/pic.webp'), ('site-news', 'n/draft.webp');

do $$ begin
  begin
    insert into public.site_news (title_en, title_ar) values ('', ' ');
    raise exception 'FAILED: a news item with no title was accepted';
  exception when check_violation then raise notice 'ok: a title is required';
  end;
  begin
    insert into public.site_news (title_en, status) values ('x', 'published');
    raise exception 'FAILED: published without a date';
  exception when check_violation then raise notice 'ok: published items have a date';
  end;
  begin
    insert into public.site_news (title_en, link_url) values ('x', 'javascript:alert(1)');
    raise exception 'FAILED: a script link was accepted';
  exception when check_violation then raise notice 'ok: links are site paths or https';
  end;
  begin
    insert into public.site_news (title_en, link_url) values ('x', '//evil.example');
    raise exception 'FAILED: a protocol-relative link was accepted';
  exception when check_violation then raise notice 'ok: no protocol-relative links';
  end;
end $$;

-- A learner.
begin;
select pg_temp.as_user('b0000000-0000-4000-8000-000000000000');
select pg_temp.check((select count(*) = 4 from public.site_news), 'a learner sees the 4 published items only');
select pg_temp.check(
  (select count(*) = 0 from public.site_news where status = 'draft'), 'drafts are hidden');
insert into public.site_news_reads (user_id, news_id)
  values ('b0000000-0000-4000-8000-000000000000', '6f1c2b80-0000-4000-8000-00000000a001');
-- Marking twice is harmless (the inbox marks with "on conflict do nothing").
insert into public.site_news_reads (user_id, news_id)
  values ('b0000000-0000-4000-8000-000000000000', '6f1c2b80-0000-4000-8000-00000000a001')
  on conflict do nothing;
select pg_temp.check((select count(*) = 1 from public.site_news_reads), 'own read saved once');
select pg_temp.check(
  (select count(*) = 1 from storage.objects where bucket_id = 'site-news'),
  'only the picture of a published item is readable');
commit;

do $$ begin
  perform pg_temp.as_user('b0000000-0000-4000-8000-000000000000');
  begin
    insert into public.site_news_reads (user_id, news_id)
      values ('c0000000-0000-4000-8000-000000000000', '6f1c2b80-0000-4000-8000-00000000a001');
    raise exception 'FAILED: a learner marked news read for someone else';
  exception when insufficient_privilege then raise notice 'ok: reads only for yourself';
  end;
  begin
    insert into public.site_news_reads (user_id, news_id)
      values ('b0000000-0000-4000-8000-000000000000', '70000000-0000-4000-8000-000000000002');
    raise exception 'FAILED: a learner marked a draft read';
  exception when insufficient_privilege then raise notice 'ok: drafts cannot be marked';
  end;
  begin
    insert into public.site_news (title_en, status, published_at) values ('spam', 'published', now());
    raise exception 'FAILED: a learner published news';
  exception when insufficient_privilege then raise notice 'ok: learners cannot write news';
  end;
  begin
    update public.site_news set title_en = 'hacked';
    if exists (select 1 from public.site_news where title_en = 'hacked') then
      raise exception 'FAILED: a learner changed news';
    end if;
    raise notice 'ok: learners cannot change news';
  end;
  begin
    delete from public.site_news_reads;
    raise exception 'FAILED: a learner deleted reads';
  exception when insufficient_privilege then raise notice 'ok: reads cannot be deleted';
  end;
  perform set_config('role', 'postgres', true);
end $$;
reset role;

-- Another learner sees none of the first learner's reads.
begin;
select pg_temp.as_user('c0000000-0000-4000-8000-000000000000');
select pg_temp.check((select count(*) = 0 from public.site_news_reads), 'reads are private');
commit;
reset role;

-- A locked account sees nothing.
begin;
select pg_temp.as_user('d0000000-0000-4000-8000-000000000000');
select pg_temp.check((select count(*) = 0 from public.site_news), 'a locked account sees no news');
commit;
reset role;

-- Signed out: no access at all.
do $$ begin
  perform set_config('role', 'anon', true);
  begin
    perform 1 from public.site_news;
    raise exception 'FAILED: a visitor read news';
  exception when insufficient_privilege then raise notice 'ok: visitors cannot read news';
  end;
end $$;
reset role;

-- The admin writes, publishes and counts reads.
begin;
select pg_temp.as_user('a0000000-0000-4000-8000-000000000000');
select pg_temp.check((select count(*) = 6 from public.site_news), 'the admin sees drafts too');
update public.site_news set status = 'published', published_at = now()
  where id = '70000000-0000-4000-8000-000000000002';
select pg_temp.check(
  (select updated_at >= created_at from public.site_news where id = '70000000-0000-4000-8000-000000000002'),
  'publishing touches updated_at');
select pg_temp.check((select count(*) = 1 from public.site_news_reads), 'the admin can count reads');
insert into storage.objects (bucket_id, name) values ('site-news', 'n/new.webp');
delete from public.site_news where id = '70000000-0000-4000-8000-000000000001';
commit;
reset role;

select pg_temp.check(
  (select count(*) = 0 from public.site_news_reads where news_id = '70000000-0000-4000-8000-000000000001'),
  'deleting news removes its reads');

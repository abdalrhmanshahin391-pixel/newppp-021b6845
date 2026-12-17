-- Run against the isolated news_test database after 10_news_rules_test.sql.
\set ON_ERROR_STOP on
\ir ../../../drizzle/migrations/0044_news_admin_command_policies.sql

do $$
begin
  if exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'site_news'
    group by cmd, roles having count(*) > 1
  ) then
    raise exception 'FAILED: overlapping news policies';
  end if;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000000', true);
  begin
    insert into public.site_news (title_en) values ('Not allowed');
    raise exception 'FAILED: learner inserted news';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000000', true);
  insert into public.site_news (id, title_en)
    values ('70000000-0000-4000-8000-000000000020', 'Admin draft');
  update public.site_news set title_en = 'Admin edited'
    where id = '70000000-0000-4000-8000-000000000020';
  if not exists (select 1 from public.site_news
    where id = '70000000-0000-4000-8000-000000000020' and title_en = 'Admin edited') then
    raise exception 'FAILED: admin cannot read or edit own draft';
  end if;
  delete from public.site_news where id = '70000000-0000-4000-8000-000000000020';
  if exists (select 1 from public.site_news where id = '70000000-0000-4000-8000-000000000020') then
    raise exception 'FAILED: admin cannot delete news';
  end if;
  raise notice 'ok: nonoverlapping news policies preserve learner and admin permissions';
end $$;
-- Uzywa in every learner's language (Dec 28 2026). A text of a lesson, a words stop, a quiz, a title
-- or a library book's page is translated the first time a learner opens it in their language, and
-- kept here for everyone after them.
--
-- * translated_texts: one row for each text and language. `key` is a fingerprint of the Arabic text
--   and what it is about, so a text that is edited later is a new text, and one that stands in many
--   lessons is paid for once.
-- * translation_spend: what a day's translations cost, at emith_meter's prices.
-- * translation_settings: on or off, the most a day may cost ($2 to begin with), and the most new
--   texts one account may open a day. Admins read and change them (translation_admin_*).
-- * translation_take / translation_save: the site's server only.
--
-- It only adds tables and functions; nothing that exists is changed or deleted. Safe to run twice.
-- Until it runs the site works as before: other languages read English.
-- Needs 20261219140000_emith_token_metering.sql (emith_cost_usd).

begin;

create table if not exists public.translated_texts (
  lang text not null check (lang ~ '^[a-z]{2,3}(-[a-z0-9]{2,8})?$'),
  key text not null check (key ~ '^[0-9a-f]{64}$'),
  -- Null while it is being translated.
  body text check (length(body) between 1 and 60000),
  claimed_at timestamptz not null default clock_timestamp(),
  claimed_by uuid,
  tries smallint not null default 1,
  saved_at timestamptz,
  primary key (lang, key)
);
create index if not exists translated_texts_claims
  on public.translated_texts (claimed_by, claimed_at);

create table if not exists public.translation_spend (
  day date primary key,
  texts integer not null default 0,
  input_tokens bigint not null default 0,
  cached_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  usd numeric(14, 8) not null default 0
);

create table if not exists public.translation_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default true,
  daily_usd numeric(8, 2) not null default 2 check (daily_usd between 0 and 1000),
  learner_daily_texts integer not null default 3000 check (learner_daily_texts >= 0),
  updated_at timestamptz not null default clock_timestamp()
);
insert into public.translation_settings (id) values (true) on conflict (id) do nothing;

-- Only the functions below read or write them.
alter table public.translated_texts enable row level security;
alter table public.translation_spend enable row level security;
alter table public.translation_settings enable row level security;
revoke all on public.translated_texts, public.translation_spend, public.translation_settings
  from public, anon, authenticated;
grant all on public.translated_texts, public.translation_spend, public.translation_settings
  to service_role;

create or replace function public.translation_day() returns date
language sql stable set search_path = '' as $$
  select (clock_timestamp() at time zone 'Asia/Amman')::date
$$;

-- The texts kept for these keys. With p_translate, also which of the missing ones this request is
-- to translate now (`mine`): each is given to one request at a time. `busy` are the ones another
-- request is translating at this moment, worth waiting for. A text whose request never came back is
-- given again after a minute; one the model got wrong three times, after a day.
-- `stopped` says why none is given: 'off', 'day' (the day's money) or 'learner' (the account's).
create or replace function public.translation_take(
  p_lang text, p_keys text[], p_user uuid, p_translate boolean
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_texts jsonb;
  v_mine jsonb := '[]'::jsonb;
  v_stopped text;
  v_set public.translation_settings;
  v_missing text[];
  v_busy jsonb;
begin
  if coalesce(array_length(p_keys, 1), 0) = 0 or array_length(p_keys, 1) > 600 then
    raise exception 'translation_bad_keys';
  end if;
  select coalesce(jsonb_object_agg(t.key, t.body), '{}'::jsonb) into v_texts
    from public.translated_texts t
   where t.lang = p_lang and t.key = any (p_keys) and t.body is not null;
  select array_agg(distinct k order by k) into v_missing
    from unnest(p_keys) as k where not v_texts ? k;
  select coalesce(jsonb_agg(t.key), '[]'::jsonb) into v_busy
    from public.translated_texts t
   where t.lang = p_lang and t.key = any (v_missing) and t.body is null
     and t.claimed_at > clock_timestamp() - interval '1 minute';
  if v_missing is null or not coalesce(p_translate, false) then
    return jsonb_build_object('texts', v_texts, 'mine', v_mine, 'busy', v_busy);
  end if;

  select * into v_set from public.translation_settings where id;
  if not coalesce(v_set.enabled, false) then
    v_stopped := 'off';
  elsif coalesce((select s.usd from public.translation_spend s
                   where s.day = public.translation_day()), 0) >= v_set.daily_usd then
    v_stopped := 'day';
  elsif p_user is not null and not coalesce(public.has_role(p_user, 'admin'), false)
    and (select count(*) from public.translated_texts t
          where t.claimed_by = p_user and t.claimed_at > clock_timestamp() - interval '1 day')
        + cardinality(v_missing) > v_set.learner_daily_texts then
    v_stopped := 'learner';
  end if;
  if v_stopped is not null then
    return jsonb_build_object('texts', v_texts, 'mine', v_mine, 'busy', v_busy, 'stopped', v_stopped);
  end if;

  -- In the order of the keys, so two requests can never wait for each other.
  with given as (
    insert into public.translated_texts as t (lang, key, claimed_by)
    select p_lang, k, p_user from unnest(v_missing) as k order by k
    on conflict (lang, key) do update
      set claimed_at = clock_timestamp(), claimed_by = excluded.claimed_by, tries = t.tries + 1
      where t.body is null
        and t.claimed_at < clock_timestamp()
            - case when t.tries < 3 then interval '1 minute' else interval '1 day' end
    returning t.key
  )
  select coalesce(jsonb_agg(given.key), '[]'::jsonb) into v_mine from given;
  -- Again, for a request that took some of them a moment ago.
  select coalesce(jsonb_agg(t.key), '[]'::jsonb) into v_busy
    from public.translated_texts t
   where t.lang = p_lang and t.key = any (v_missing) and t.body is null and not v_mine ? t.key
     and t.claimed_at > clock_timestamp() - interval '1 minute';
  return jsonb_build_object('texts', v_texts, 'mine', v_mine, 'busy', v_busy);
end $$;

-- Keeps translations and writes down their cost. The other texts are free to be tried again at
-- once: `p_failed`, which the model got wrong, up to three times; `p_unanswered`, when it gave no
-- answer at all (down, busy), as if they had not been tried.
create or replace function public.translation_save(
  p_lang text, p_texts jsonb, p_failed text[], p_unanswered text[],
  p_input bigint, p_cached bigint, p_output bigint
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_saved integer;
begin
  update public.translated_texts t
     set body = e.value, saved_at = clock_timestamp()
    from jsonb_each_text(coalesce(p_texts, '{}'::jsonb)) as e
   where t.lang = p_lang and t.key = e.key and t.body is null and length(e.value) > 0;
  get diagnostics v_saved = row_count;
  update public.translated_texts t
     set claimed_at = clock_timestamp() - interval '1 minute',
         tries = case when t.key = any (p_unanswered) then greatest(t.tries - 1, 0) else t.tries end
   where t.lang = p_lang and t.key = any (p_failed || p_unanswered) and t.body is null;
  insert into public.translation_spend as s
    (day, texts, input_tokens, cached_tokens, output_tokens, usd)
  values (public.translation_day(), v_saved, greatest(coalesce(p_input, 0), 0),
          greatest(coalesce(p_cached, 0), 0), greatest(coalesce(p_output, 0), 0),
          coalesce(public.emith_cost_usd(p_input, p_cached, p_output), 0))
  on conflict (day) do update
    set texts = s.texts + excluded.texts,
        input_tokens = s.input_tokens + excluded.input_tokens,
        cached_tokens = s.cached_tokens + excluded.cached_tokens,
        output_tokens = s.output_tokens + excluded.output_tokens,
        usd = s.usd + excluded.usd;
end $$;

-- Throws away some texts' translations, so the next learner who opens them gets new ones.
create or replace function public.translation_forget(p_lang text, p_keys text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_gone integer;
begin
  delete from public.translated_texts t where t.lang = p_lang and t.key = any (p_keys);
  get diagnostics v_gone = row_count;
  return v_gone;
end $$;

-- The admin page: the settings, today's and the month's cost, and how much each language has.
create or replace function public.translation_admin_read() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_day date := public.translation_day();
begin
  if auth.uid() is null or not coalesce(public.has_role(auth.uid(), 'admin'), false) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'enabled', s.enabled,
      'dailyUsd', s.daily_usd,
      'todayUsd', coalesce((select usd from public.translation_spend where day = v_day), 0),
      'monthUsd', coalesce((select sum(usd) from public.translation_spend
                             where day >= date_trunc('month', v_day)::date), 0),
      'languages', coalesce((
        select jsonb_agg(jsonb_build_object('code', l.lang, 'texts', l.n) order by l.n desc, l.lang)
          from (select lang, count(*) as n from public.translated_texts
                 where body is not null group by lang) l), '[]'::jsonb))
      from public.translation_settings s where s.id
  );
end $$;

create or replace function public.translation_admin_set(p_enabled boolean, p_daily_usd numeric)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not coalesce(public.has_role(auth.uid(), 'admin'), false) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_enabled is null or p_daily_usd is null or p_daily_usd < 0 or p_daily_usd > 1000 then
    raise exception 'Invalid setting';
  end if;
  update public.translation_settings
     set enabled = p_enabled, daily_usd = round(p_daily_usd, 2), updated_at = clock_timestamp()
   where id;
  return public.translation_admin_read();
end $$;

revoke all on function public.translation_day() from public, anon, authenticated;
revoke all on function public.translation_take(text, text[], uuid, boolean)
  from public, anon, authenticated;
revoke all on function public.translation_save(text, jsonb, text[], text[], bigint, bigint, bigint)
  from public, anon, authenticated;
revoke all on function public.translation_forget(text, text[]) from public, anon, authenticated;
revoke all on function public.translation_admin_read() from public, anon;
revoke all on function public.translation_admin_set(boolean, numeric) from public, anon;
grant execute on function public.translation_day() to service_role;
grant execute on function public.translation_take(text, text[], uuid, boolean) to service_role;
grant execute on function public.translation_save(text, jsonb, text[], text[], bigint, bigint, bigint)
  to service_role;
grant execute on function public.translation_forget(text, text[]) to service_role;
grant execute on function public.translation_admin_read() to authenticated, service_role;
grant execute on function public.translation_admin_set(boolean, numeric)
  to authenticated, service_role;

commit;

notify pgrst, 'reload schema';

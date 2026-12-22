-- Uzywa: three plans without voice (3 months, 7 months, 1 year). Same content as
-- drizzle/migrations/0045_no_voice_term_plans.sql. Safe to run more than once.
-- Run it once in Supabase > SQL Editor > New query > paste > Run.

begin;

-- Uzywa: three plans without voice, paid for a stretch of months (Dec 2026).
--   Lessons and Books, 3 months  $25  (renews every 3 months)
--   Lessons and Books, 7 months  $49  (renews every 7 months)
--   Lessons and Books, 1 year    $79  (renews every year)
-- Each: lessons, exercises, books and Emith in writing, 1,000 Emith requests a month (back on the
-- 1st, Amman time, like every plan). No voice at all: free_talk_seconds = 0 refuses every call
-- (free conversation, lessons and books by voice: free_talk_reserve finds no time) and keeps the
-- whiteboard silent (boardVoice says "none"; it still writes every step).
-- plans.billing_months may now be any number of months from 1 to 12 (it was 1 or 3).
-- The plans start as copies of Books Reader (or Uzyra when that is missing), then get their own
-- price, period and wording. Opening Admin > Plans afterwards creates their prices in Paddle.
-- Safe to run more than once: it adds three plans and widens one check; nothing is deleted.

alter table public.plans drop constraint if exists plans_billing_months_check;
alter table public.plans
  add constraint plans_billing_months_check check (billing_months between 1 and 12);

create temp table no_voice_term_plan on commit drop as
  select * from public.plans
  where slug in ('books_reader', 'uzyra')
  order by (slug = 'books_reader') desc
  limit 1;

create or replace function pg_temp.add_term_plan(p_slug text, p_name text, p_tagline text,
  p_cents integer, p_months integer, p_sort integer, p_requests integer) returns void
language plpgsql as $$
begin
  truncate pg_temp.no_voice_term_plan;
  insert into pg_temp.no_voice_term_plan
    select * from public.plans
    where slug in ('books_reader', 'uzyra')
    order by (slug = 'books_reader') desc
    limit 1;
  update pg_temp.no_voice_term_plan set
    slug = p_slug, name = p_name, tagline = p_tagline,
    price_cents = p_cents, yearly_cents = 0, once_cents = 0, compare_cents = null,
    billing_kind = 'monthly', billing_months = p_months,
    sort = p_sort, highlight = false, published = true, cta_label = '',
    ribbon_label = null, ribbon_color = null, offer_ends_at = null,
    free_talk_seconds = 0, free_talk_period = 'daily', rita_voice_minutes_monthly = 0,
    max_groq_requests = p_requests,
    perks = array['Path lessons and exercises', 'Book study with Emith', 'Whiteboard explanations in writing', 'Flashcards and word games'],
    paddle_price_monthly = null, paddle_price_yearly = null, paddle_price_once = null,
    created_at = now(), updated_at = now();
  insert into public.plans select * from pg_temp.no_voice_term_plan
  on conflict (slug) do update set
    name = excluded.name, tagline = excluded.tagline,
    price_cents = excluded.price_cents, yearly_cents = 0, once_cents = 0,
    billing_kind = 'monthly', billing_months = excluded.billing_months,
    sort = excluded.sort, published = true,
    free_talk_seconds = 0, free_talk_period = 'daily', rita_voice_minutes_monthly = 0,
    max_groq_requests = excluded.max_groq_requests, perks = excluded.perks;
end $$;

select pg_temp.add_term_plan('study_3m', 'Lessons and Books, 3 months',
  'Lessons, books and Emith in writing. No calls.', 2500, 3, 7, 1000);
select pg_temp.add_term_plan('study_7m', 'Lessons and Books, 7 months',
  'Lessons, books and Emith in writing. No calls.', 4900, 7, 8, 1000);
select pg_temp.add_term_plan('study_12m', 'Lessons and Books, 1 year',
  'Lessons, books and Emith in writing. No calls.', 7900, 12, 9, 1000);

commit;

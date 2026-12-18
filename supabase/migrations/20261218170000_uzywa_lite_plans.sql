-- Uzywa Lite: 300 Emith requests a month and no whiteboard on the three plans without voice.
-- Same content as drizzle/migrations/0046_uzywa_lite_plans.sql. Run after 20261217190000.
-- Run it once in Supabase > SQL Editor > New query > paste > Run.

begin;

-- Uzywa Lite (Dec 2026): the three plans without voice from 0045 become "Uzywa Lite", with
-- 300 Emith requests a month and no whiteboard. Everything else stays as 0045 left it:
--   Uzywa Lite, 3 months  $25  (renews every 3 months)
--   Uzywa Lite, 7 months  $49  (renews every 7 months)
--   Uzywa Lite, 1 year    $79  (renews every year)
-- They keep lessons, exercises, books, Emith in writing, flashcards and games. They have no voice
-- (free_talk_seconds = 0: no free conversation, no lessons or books by voice) and, new here, no
-- whiteboard explanations: plans.feature_whiteboard = false makes the study page and the server
-- refuse the board with a note that points to the plans with voice.
-- plans.feature_whiteboard is new and true by default, so every other plan keeps its board.
-- Safe to run more than once: it adds one column and updates three plans; nothing is deleted.

alter table public.plans
  add column if not exists feature_whiteboard boolean not null default true;

update public.plans set
  name = case slug
    when 'study_3m' then 'Uzywa Lite, 3 months'
    when 'study_7m' then 'Uzywa Lite, 7 months'
    else 'Uzywa Lite, 1 year' end,
  tagline = 'Lessons, books and Emith in writing. No voice.',
  max_groq_requests = 300,
  feature_whiteboard = false,
  free_talk_seconds = 0,
  rita_voice_minutes_monthly = 0,
  perks = array['Path lessons and exercises', 'Books with Emith beside every page',
                'Flashcards, quizzes and word games'],
  updated_at = now()
where slug in ('study_3m', 'study_7m', 'study_12m');

commit;

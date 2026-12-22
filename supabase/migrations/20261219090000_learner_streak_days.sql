-- Uzywa: the daily streak (السلسلة اليومية), the flame and count in the top bar.
-- One row for each day a learner opened the site. The flame, the calendar and the "your streak
-- went up" pop-up read it. Learning that is already saved (cards, lessons, talks) counts too, so
-- nobody starts from nothing.
-- Safe to run more than once: it only adds one new table and its rules; nothing that exists is
-- changed or deleted. Run it once in Supabase > SQL Editor > New query > paste > Run.
-- Until it runs, the site still works: the flame then counts learning days only, with no pop-up.

create table if not exists public.learner_streak_days (
  user_id uuid not null,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.learner_streak_days enable row level security;

-- A learner sees and adds only their own days, and only today (give or take a day, for time
-- zones): no filling in the past, no changing or deleting.
drop policy if exists "learners read own streak days" on public.learner_streak_days;
create policy "learners read own streak days" on public.learner_streak_days
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "learners add today to own streak" on public.learner_streak_days;
create policy "learners add today to own streak" on public.learner_streak_days
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and day between (now() at time zone 'utc')::date - 1 and (now() at time zone 'utc')::date + 1
  );

grant select, insert on public.learner_streak_days to authenticated;
grant all on public.learner_streak_days to service_role;

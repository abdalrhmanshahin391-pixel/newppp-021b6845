-- What complete_path_words relies on, for a plain Postgres test database. Never applied to the real
-- project. The Supabase parts themselves come from supabase/tests/news/00_supabase_stub.sql.
create table public.subscribers (user_id uuid primary key);
create or replace function public.service_access(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.subscribers where user_id = p_user)
$$;
create table public.rita_path_items (
  id uuid primary key,
  kind text not null,
  exercise_mode text
);
create table public.rita_path_words (
  item_id uuid primary key references public.rita_path_items (id) on delete cascade,
  words jsonb not null default '[]'::jsonb
);
insert into public.rita_path_items values
  ('00000000-0000-4000-8000-0000000000a1', 'exercises', 'words'),
  ('00000000-0000-4000-8000-0000000000a2', 'exercises', 'words'),
  ('00000000-0000-4000-8000-0000000000a3', 'exercises', 'quiz');
insert into public.rita_path_words values
  ('00000000-0000-4000-8000-0000000000a1', '[{"id":"w-01"},{"id":"w-02"},{"id":"w-03"}]'),
  ('00000000-0000-4000-8000-0000000000a2', '[]'),
  ('00000000-0000-4000-8000-0000000000a3', '[{"id":"w-01"}]');
insert into public.subscribers values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000004');
insert into public.locked_accounts values ('00000000-0000-4000-8000-000000000004');

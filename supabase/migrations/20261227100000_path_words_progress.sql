-- The words stops a learner finished («كلمات» on the lesson path), so each one opens the next and a
-- finished one shows its tick on every device.
-- It only adds one table, its rules and one function; nothing that exists is changed or deleted.
-- Safe to run twice. Run it once in Supabase > SQL Editor > New query > paste > Run.
-- Until it runs the site works as before: no words stop is locked and none shows a tick.

begin;

create table if not exists public.rita_path_item_progress (
  user_id uuid not null,
  item_id uuid not null references public.rita_path_items (id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
create index if not exists rita_path_item_progress_item on public.rita_path_item_progress (item_id);

alter table public.rita_path_item_progress enable row level security;

-- A learner reads only their own rows. There is no rule for adding, changing or deleting: a row is
-- written only by the function below, after its checks.
drop policy if exists "learners read own finished stops" on public.rita_path_item_progress;
create policy "learners read own finished stops" on public.rita_path_item_progress
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.rita_path_item_progress from anon, authenticated;
grant select on public.rita_path_item_progress to authenticated;
grant all on public.rita_path_item_progress to service_role;

-- Marks a words stop as finished for the signed-in learner. The page sends the ids of the words the
-- learner got right; the stop is saved only when they are all of its words as they are now, so a
-- half-solved stop, or one whose words changed meanwhile, is refused.
-- Answers: {"saved": true} or {"saved": false, "missing": <how many words are still owed>}.
create or replace function public.complete_path_words(p_item uuid, p_words text[])
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_words jsonb;
  v_total integer;
  v_missing integer;
begin
  if v_user is null or not coalesce(public.account_active(v_user), false) then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if not coalesce(public.service_access(v_user), false) then
    raise exception 'subscription_required' using errcode = '42501';
  end if;

  select w.words into v_words
    from public.rita_path_words w
    join public.rita_path_items i on i.id = w.item_id
   where w.item_id = p_item and i.kind = 'exercises' and i.exercise_mode = 'words';
  if v_words is null then
    raise exception 'words stop not found' using errcode = 'P0002';
  end if;

  select count(*), count(*) filter (
           where not coalesce(word.value ->> 'id' = any (coalesce(p_words, '{}'::text[])), false))
    into v_total, v_missing
    from jsonb_array_elements(v_words) as word;
  if v_total = 0 or v_missing > 0 then
    return jsonb_build_object('saved', false, 'missing', v_missing);
  end if;

  insert into public.rita_path_item_progress (user_id, item_id)
  values (v_user, p_item)
  on conflict (user_id, item_id) do nothing;
  return jsonb_build_object('saved', true);
end $$;
revoke all on function public.complete_path_words(uuid, text[]) from public, anon;
grant execute on function public.complete_path_words(uuid, text[]) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';

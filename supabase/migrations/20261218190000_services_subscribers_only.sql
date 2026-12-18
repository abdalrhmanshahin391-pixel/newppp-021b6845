-- Services for subscribers only: a signed-in learner without a subscription still sees every
-- service and lesson, but cannot open or use any of them. Admins keep full access; paid plans
-- (Uzywa Lite included) and running special offers keep their own rules.
-- Same content as drizzle/migrations/0048_services_subscribers_only.sql. Run after 20261218170000.
-- Safe to run twice. Run it once in Supabase > SQL Editor > New query > paste > Run.

begin;

-- 1) Who may use the services: admins, a proven paid plan, or a running offer.
create or replace function public.service_access(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_paid boolean := false;
begin
  if p_user is null then return false; end if;
  if coalesce(public.has_role(p_user, 'admin'::public.app_role), false) then return true; end if;
  select coalesce(p.price_cents, 0) > 0 or coalesce(p.yearly_cents, 0) > 0 or coalesce(p.once_cents, 0) > 0
    into v_paid
    from public.plans p
   where p.slug = public.quota_plan_slug(p_user);
  if coalesce(v_paid, false) then return true; end if;
  return exists (
    select 1 from public.toolkit_claims c
     where c.user_id = p_user
       and c.offer_id is not null
       and (c.expires_at is null or c.expires_at > clock_timestamp())
  );
end $$;
revoke all on function public.service_access(uuid) from public, anon, authenticated;
grant execute on function public.service_access(uuid) to service_role;

-- The same answer for the signed-in learner (used by the rules below and by the app).
create or replace function public.my_service_access() returns boolean
language sql security definer set search_path = '' as $$
  select public.service_access((select auth.uid()));
$$;
revoke all on function public.my_service_access() from public, anon;
grant execute on function public.my_service_access() to authenticated, service_role;

-- 2) The free plan keeps no services: no free Emith requests (were 30), no free conversation
--    minutes, no AI questions, summaries or cards. Paid plans are not touched.
update public.plans set
  max_groq_requests = 0,
  free_talk_seconds = 0,
  rita_voice_minutes_monthly = 0,
  max_ai_questions = 0,
  max_summaries = 0,
  max_all_in_one_lectures = 0,
  max_all_in_one_questions = 0,
  max_archive_questions = 0,
  max_flashcards = 0,
  feature_ai_import = false,
  feature_all_in_one = false,
  feature_archive_qgen = false,
  feature_lecture_qgen = false,
  feature_review = false,
  feature_whiteboard = false,
  updated_at = now()
where slug = 'starter';

-- 3) Lesson and book content itself is read only by learners with access. The lists, titles and
--    covers stay readable, so the services are still seen.
drop policy if exists "path words are readable" on public.rita_path_words;
create policy "path words are readable" on public.rita_path_words
  for select to authenticated
  using (
    (select auth.uid()) is not null
    and (select public.account_active((select auth.uid())))
    and (select public.my_service_access())
  );

drop policy if exists "readers open pages of published books" on storage.objects;
create policy "readers open pages of published books" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'book-pages'
    and (select auth.uid()) is not null
    and (select public.account_active((select auth.uid())))
    and (select public.my_service_access())
    and exists (
      select 1 from public.books b
      where b.id::text = split_part(objects.name, '/', 1) and b.status = 'published'
    )
  );

drop policy if exists "readers open published book files" on storage.objects;
create policy "readers open published book files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'book-files'
    and (select auth.uid()) is not null
    and (select public.account_active((select auth.uid())))
    and (select public.my_service_access())
    and exists (
      select 1 from public.books b
      where b.file_path = objects.name and b.status = 'published'
    )
  );

drop policy if exists "learners read path item files" on storage.objects;
create policy "learners read path item files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'rita-lesson-resources'
    and (select auth.uid()) is not null
    and (select public.account_active((select auth.uid())))
    and (select public.my_service_access())
    and exists (select 1 from public.rita_path_item_resources r where r.file_path = objects.name)
  );

drop policy if exists "learners read linked guide files" on storage.objects;
create policy "learners read linked guide files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'rita-guides'
    and (select auth.uid()) is not null
    and (select public.account_active((select auth.uid())))
    and (select public.my_service_access())
    and exists (
      select 1
      from public.rita_lesson_guides guide
      join public.rita_lessons lesson on lesson.study_guide_id = guide.id
      where guide.learner_path = objects.name
        and guide.status = 'ready'
        and lesson.status = 'published'
        and lesson.experience = 'study'
    )
  );

-- Film clip posters stay readable; the videos themselves need access.
drop policy if exists "signed-in read film clip files" on storage.objects;
create policy "signed-in read film clip files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'rita-film-clips'
    and (select auth.uid()) is not null
    and (select public.account_active((select auth.uid())))
    and (
      exists (select 1 from public.rita_film_clips c where c.poster_path = objects.name)
      or (
        (select public.my_service_access())
        and exists (select 1 from public.rita_film_clips c where c.video_path = objects.name)
      )
    )
  );

commit;

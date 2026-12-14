-- Speed: the lesson tables' rules asked "is this user an admin?" once for every row
-- (hundreds of times for one lesson path). Wrapping the check in (select ...) makes Postgres
-- ask once per request. Who can read or change what is exactly the same as before.

-- Books
drop policy if exists "published curricula are readable" on public.rita_curricula;
create policy "published curricula are readable" on public.rita_curricula
  for select to authenticated
  using (
    status = 'published'
    or (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  );
drop policy if exists "admins manage curricula" on public.rita_curricula;
create policy "admins manage curricula" on public.rita_curricula
  for all to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)))
  with check ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));

-- Lessons
drop policy if exists "published lessons are readable" on public.rita_lessons;
create policy "published lessons are readable" on public.rita_lessons
  for select to authenticated
  using (
    (select public.has_role((select auth.uid()), 'admin'::public.app_role))
    or (
      status = 'published'
      and exists (
        select 1 from public.rita_curricula c
        where c.id = curriculum_id and c.status = 'published'
      )
    )
  );
drop policy if exists "admins manage lessons" on public.rita_lessons;
create policy "admins manage lessons" on public.rita_lessons
  for all to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)))
  with check ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));

-- Progress (still read-only for users; the server writes it)
drop policy if exists "users read own lesson progress" on public.rita_lesson_progress;
create policy "users read own lesson progress" on public.rita_lesson_progress
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    or (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  );

-- Lesson resources
drop policy if exists "published lesson resources are readable" on public.rita_lesson_resources;
create policy "published lesson resources are readable" on public.rita_lesson_resources
  for select to authenticated
  using (
    (select public.has_role((select auth.uid()), 'admin'::public.app_role))
    or exists (
      select 1
      from public.rita_lessons l
      join public.rita_curricula c on c.id = l.curriculum_id
      where l.id = lesson_id and l.status = 'published' and c.status = 'published'
    )
  );
drop policy if exists "admins manage lesson resources" on public.rita_lesson_resources;
create policy "admins manage lesson resources" on public.rita_lesson_resources
  for all to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)))
  with check ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));

-- Lesson slides (admin side; the learners' rule has no admin check)
drop policy if exists "admins manage lesson slides" on public.rita_lesson_slides;
create policy "admins manage lesson slides" on public.rita_lesson_slides
  for all to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)))
  with check ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));

-- Study guides (admin side)
drop policy if exists "admins manage lesson guides" on public.rita_lesson_guides;
create policy "admins manage lesson guides" on public.rita_lesson_guides
  for all to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)))
  with check ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));

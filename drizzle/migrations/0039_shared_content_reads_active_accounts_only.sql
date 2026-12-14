-- Shared course material stays readable by learners, but every read is now tied to the
-- caller: a signed-in account that is not locked. Guests no longer match these rules.

drop policy if exists "path items are readable" on public.rita_path_items;
create policy "path items are readable" on public.rita_path_items
  for select to authenticated
  using ((select auth.uid()) is not null and (select public.account_active((select auth.uid()))));

drop policy if exists "path words are readable" on public.rita_path_words;
create policy "path words are readable" on public.rita_path_words
  for select to authenticated
  using ((select auth.uid()) is not null and (select public.account_active((select auth.uid()))));

drop policy if exists "published course images are readable" on storage.objects;
create policy "published course images are readable" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'course-images'
    and (select auth.uid()) is not null
    and (select public.account_active((select auth.uid())))
    and (
      (select public.has_role((select auth.uid()), 'admin'::public.app_role))
      or exists (
        select 1 from public.courses c
        where c.published = true
          and (c.image_url = objects.name or c.image_url like ('%' || '/course-images/' || objects.name))
      )
    )
  );

drop policy if exists "readers open pages of published books" on storage.objects;
create policy "readers open pages of published books" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'book-pages'
    and (select auth.uid()) is not null
    and (select public.account_active((select auth.uid())))
    and exists (
      select 1 from public.books b
      where b.id::text = split_part(objects.name, '/', 1) and b.status = 'published'
    )
  );

drop policy if exists "learners read path item files" on storage.objects;
create policy "learners read path item files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'rita-lesson-resources'
    and (select auth.uid()) is not null
    and (select public.account_active((select auth.uid())))
    and exists (select 1 from public.rita_path_item_resources r where r.file_path = objects.name)
  );

drop policy if exists "signed-in read film clip files" on storage.objects;
create policy "signed-in read film clip files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'rita-film-clips'
    and (select auth.uid()) is not null
    and (select public.account_active((select auth.uid())))
    and exists (
      select 1 from public.rita_film_clips c
      where c.video_path = objects.name or c.poster_path = objects.name
    )
  );

drop policy if exists "site-media published readable" on storage.objects;
create policy "site-media published readable" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'site-media'
    and (select auth.uid()) is not null
    and (select public.account_active((select auth.uid())))
    and (
      (select public.has_role((select auth.uid()), 'admin'::public.app_role))
      or exists (select 1 from public.site_images si where si.path = objects.name)
    )
  );

drop policy if exists "lesson images are public" on storage.objects;
create policy "lesson images are public" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'rita-lesson-images'
    and (select auth.uid()) is not null
    and (select public.account_active((select auth.uid())))
    and (
      (select public.has_role((select auth.uid()), 'admin'::public.app_role))
      or exists (
        select 1 from public.rita_lessons l
        where l.status = 'published'
          and l.image_url like ('%/rita-lesson-images/' || objects.name || '%')
      )
    )
  );

drop policy if exists "learners read linked guide files" on storage.objects;
create policy "learners read linked guide files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'rita-guides'
    and (select auth.uid()) is not null
    and (select public.account_active((select auth.uid())))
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

drop policy if exists "readers open published book files" on storage.objects;
create policy "readers open published book files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'book-files'
    and (select auth.uid()) is not null
    and (select public.account_active((select auth.uid())))
    and exists (
      select 1 from public.books b
      where b.file_path = objects.name and b.status = 'published'
    )
  );
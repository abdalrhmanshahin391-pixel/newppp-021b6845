drop policy if exists "signed-in read film clip files" on storage.objects;
create policy "signed-in read film clip files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'rita-film-clips'
    and exists (
      select 1 from public.rita_film_clips c
      where c.video_path = objects.name or c.poster_path = objects.name
    )
  );
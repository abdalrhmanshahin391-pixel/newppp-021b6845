-- Uzywa: news inbox (the envelope in the top bar).
-- Fixes "We couldn't load your messages": the inbox reads the tables site_news and
-- site_news_reads, which this SQL creates. Same content as drizzle/migrations/0041_site_news_inbox.sql.
-- Safe to run more than once: it only adds new tables, rules, a private picture bucket and the
-- two welcome messages; nothing that exists is changed or deleted.
-- Run it once in Supabase > SQL Editor > New query > paste > Run.

-- The news inbox in the top bar (the envelope with the red count).
--  - site_news: what the admin writes (two welcome messages, then news and updates). Learners read
--    only what is published; only admins write.
--  - site_news_reads: which items each learner has opened. A learner sees and adds only their own
--    rows (plain user ids, no link to the auth tables).
--  - site-news: a private bucket for the pictures on news cards; a learner can read a picture only
--    while a published item uses it.
-- New tables only: nothing that exists is changed, so existing accounts are not affected.

create table if not exists public.site_news (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'news' check (kind in ('welcome', 'news', 'update')),
  title_ar text not null default '' check (char_length(title_ar) <= 140),
  title_en text not null default '' check (char_length(title_en) <= 140),
  body_ar text not null default '' check (char_length(body_ar) <= 4000),
  body_en text not null default '' check (char_length(body_en) <= 4000),
  image_path text check (image_path is null or char_length(image_path) between 1 and 300),
  art text check (art is null or art in ('cheer', 'teach', 'idea', 'wave', 'stand', 'laptop', 'listen', 'think')),
  link_url text check (
    link_url is null
    or (char_length(link_url) <= 300 and (link_url ~ '^/[^/]' or link_url = '/' or link_url ~ '^https://'))
  ),
  link_label_ar text check (link_label_ar is null or char_length(link_label_ar) <= 40),
  link_label_en text check (link_label_en is null or char_length(link_label_en) <= 40),
  sort_order integer not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint site_news_has_title check (char_length(btrim(title_ar)) > 0 or char_length(btrim(title_en)) > 0),
  constraint site_news_published_has_date check (status <> 'published' or published_at is not null)
);

create index if not exists site_news_published_idx
  on public.site_news (published_at desc)
  where status = 'published';

create table if not exists public.site_news_reads (
  user_id uuid not null,
  news_id uuid not null references public.site_news (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, news_id)
);

create index if not exists site_news_reads_news_idx on public.site_news_reads (news_id);

create or replace function public.site_news_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists site_news_touch on public.site_news;
create trigger site_news_touch before update on public.site_news
  for each row execute function public.site_news_touch();

alter table public.site_news enable row level security;
alter table public.site_news_reads enable row level security;

drop policy if exists "learners read published news" on public.site_news;
create policy "learners read published news" on public.site_news
  for select to authenticated
  using (
    (status = 'published' and (select public.account_active((select auth.uid()))))
    or (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  );

drop policy if exists "admins write news" on public.site_news;
create policy "admins write news" on public.site_news
  for all to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'::public.app_role)))
  with check ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));

drop policy if exists "learners read own news reads" on public.site_news_reads;
create policy "learners read own news reads" on public.site_news_reads
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  );

drop policy if exists "learners mark own news read" on public.site_news_reads;
create policy "learners mark own news read" on public.site_news_reads
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.site_news n where n.id = news_id and n.status = 'published')
  );

revoke all on public.site_news, public.site_news_reads from anon;
grant select, insert, update, delete on public.site_news to authenticated;
grant select, insert on public.site_news_reads to authenticated;
grant all on public.site_news, public.site_news_reads to service_role;

-- Pictures for news cards.
-- The private site-news bucket is created through the Storage API.

drop policy if exists "site-news pictures of published news" on storage.objects;
create policy "site-news pictures of published news" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'site-news'
    and (
      (select public.has_role((select auth.uid()), 'admin'::public.app_role))
      or (
        (select public.account_active((select auth.uid())))
        and exists (
          select 1 from public.site_news n
          where n.status = 'published' and n.image_path = objects.name
        )
      )
    )
  );

drop policy if exists "site-news admin insert" on storage.objects;
create policy "site-news admin insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'site-news'
    and (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  );

drop policy if exists "site-news admin update" on storage.objects;
create policy "site-news admin update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'site-news'
    and (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  );

drop policy if exists "site-news admin delete" on storage.objects;
create policy "site-news admin delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'site-news'
    and (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  );

-- The two welcome messages every account receives (the admin can edit them in /admin/news).
insert into public.site_news
  (id, kind, art, sort_order, status, published_at, link_url,
   title_ar, body_ar, link_label_ar, title_en, body_en, link_label_en)
values
  (
    '6f1c2b80-0000-4000-8000-00000000a001', 'welcome', 'cheer', 1, 'published', now(), '/learn',
    'أهلين! أنا إيمث',
    E'صار عندك مكان تتعلّم فيه اللغة على راحتك، وأنا رفيقتك فيه.\n\nبكل درس وبكل كتاب بكون جنبك: بشرحلك الصعب، بسألك عن الباقي، وبفرحلك لما تفهمها.\n\nخطوة صغيرة كل يوم بتعمل فرق كبير. يلا نبلّش؟',
    'ابدأ التعلّم',
    'Hi there, I''m Emith',
    E'You now have a place to learn a language at your own pace, and I''m your partner in it.\n\nIn every lesson and every book I''m right beside you: I explain the hard parts, quiz you on the rest, and cheer when it clicks.\n\nA small step every day goes a long way. Shall we start?',
    'Start learning'
  ),
  (
    '6f1c2b80-0000-4000-8000-00000000a002', 'welcome', 'teach', 2, 'published', now(), '/learn',
    'يوزيوا بدقيقة',
    E'هيك بتمشي الأمور هون:\n• الدروس: طريق قصير خطوة بخطوة، من أول كلمة لأول جملة بتحكيها.\n• حدّد أي كلمة أو جملة بالدرس، وأنا بشرحلك ياها، بعطيك معناها كلمة كلمة، أو بعملك منها بطاقات وتمارين.\n• احكي مع يوزيوا بالصوت عن أي إشي، وهي بتصحّحلك بلطف.\n• المكتبة فيها كتب وقصص تقرأها وأنا معك.\n• الرصيد فوق بيوريك كم ضايلك من وقت الحكي ومن طلباتي.\n\nوهون بهالصندوق رح يوصلك كل خبر وكل تحديث جديد.',
    'يلا نشوف',
    'Uzywa in a minute',
    E'Here''s how it works:\n• Lessons: a short path, step by step, from your first word to your first real sentence.\n• Select any word or sentence in a lesson and I''ll explain it, give you its meaning word by word, or turn it into flashcards and exercises.\n• Talk with Uzywa out loud about anything, and she corrects you gently.\n• The library has books and stories to read with me by your side.\n• Your credits at the top show how much talk time and how many of my requests you have left.\n\nAnd right here in this inbox you''ll get every bit of news and every update.',
    'Take a look'
  )
on conflict (id) do nothing;

-- Check: should show 2 (the two welcome messages).
select count(*) as welcome_messages from public.site_news where kind = 'welcome' and status = 'published';

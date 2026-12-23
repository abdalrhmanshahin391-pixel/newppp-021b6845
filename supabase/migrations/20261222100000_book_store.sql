-- ===== 2) قسم الكتب للبيع =====
-- Uzywa's own books, sold one by one (Dec 2026): a section of the library for books written by
-- Uzywa that a learner buys once and keeps. Safe to run more than once. Needs the library updates
-- (status, import key, cards). The Dodo product columns work as in 20261219200000_dodo_payments.sql.
--
-- * book_products: which books are in the section, with a price and one switch, `locked`.
--     locked = false  the book opens like every other book of the library (what we start with)
--     locked = true   only an admin and whoever bought it can open it; a subscription is not enough
--   A book cannot be locked before it has a price. No price is set here: the admin sets it in
--   /admin/books («كتب للبيع»).
-- * book_purchases: every purchase, once per payment. As for plans and top-ups, only live payments
--   open a book. A bought book opens without a subscription too.
-- * my_book_state(book): may the signed-in learner open this book, and if not, why. The site's
--   server asks it before it hands over the file of one of our own books (they are not public
--   files any more), and the rules below ask the same for files in the private buckets.

create table if not exists public.book_products (
  book_id uuid primary key references public.books (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9_]{3,40}$'),
  price_cents integer check (price_cents is null or price_cents between 50 and 100000),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  locked boolean not null default false,
  active boolean not null default true,
  sort integer not null default 0,
  dodo_product_test text,
  dodo_product_live text,
  updated_at timestamptz not null default clock_timestamp(),
  constraint book_products_locked_price check (not locked or price_cents is not null)
);
grant all on public.book_products to service_role;
alter table public.book_products enable row level security;
revoke all on public.book_products from public, anon, authenticated;

-- The book's id and slug are kept as they were bought (no foreign key: a sale outlives its book).
create table if not exists public.book_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  book_id uuid not null,
  slug text not null,
  transaction_id text not null unique,
  environment text not null check (environment in ('live', 'sandbox')),
  created_at timestamptz not null default clock_timestamp()
);
grant all on public.book_purchases to service_role;
create index if not exists book_purchases_user on public.book_purchases (user_id, book_id);
alter table public.book_purchases enable row level security;
revoke all on public.book_purchases from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Who may open what

create or replace function public.book_bought(p_user uuid, p_book uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.book_purchases
     where user_id = p_user and book_id = p_book and environment = 'live'
  )
$$;

-- 'open', or why not: 'signin', 'none' (no such book for this learner), 'buy', 'subscribe'.
create or replace function public.book_state(p_user uuid, p_book uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v_status text; v_locked boolean; v_ok boolean := true;
begin
  if p_user is null then return 'signin'; end if;
  select status into v_status from public.books where id = p_book;
  if not found then return 'none'; end if;
  if coalesce(public.has_role(p_user, 'admin'::public.app_role), false) then return 'open'; end if;
  if v_status is distinct from 'published' then return 'none'; end if;
  if to_regprocedure('public.account_active(uuid)') is not null then
    execute 'select public.account_active($1)' into v_ok using p_user;
    if not coalesce(v_ok, false) then return 'none'; end if;
  end if;
  if public.book_bought(p_user, p_book) then return 'open'; end if;
  select locked into v_locked from public.book_products where book_id = p_book;
  if coalesce(v_locked, false) then return 'buy'; end if;
  -- Not for sale (or not locked yet): the library's own rule, subscribers only (20261218190000).
  if to_regprocedure('public.service_access(uuid)') is not null then
    execute 'select public.service_access($1)' into v_ok using p_user;
    if not coalesce(v_ok, false) then return 'subscribe'; end if;
  end if;
  return 'open';
end $$;

create or replace function public.my_book_state(p_book uuid) returns text
language sql stable security definer set search_path = '' as $$
  select public.book_state((select auth.uid()), p_book)
$$;

-- For the row rules: a locked book is closed to everyone but admins and its buyers.
create or replace function public.my_book_not_locked(p_book uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.book_products where book_id = p_book and locked)
      or coalesce(public.has_role((select auth.uid()), 'admin'::public.app_role), false)
      or public.book_bought((select auth.uid()), p_book)
$$;

-- The book a stored file belongs to ('book-files' by its path, 'book-pages' by its folder).
create or replace function public.book_of_file(p_bucket text, p_name text) returns uuid
language sql stable security definer set search_path = '' as $$
  select b.id from public.books b
   where (p_bucket = 'book-files' and b.file_path = p_name)
      or (p_bucket = 'book-pages' and b.id::text = split_part(p_name, '/', 1))
   limit 1
$$;

-- On top of the rules that are there: a locked book's files and pages need a purchase, ...
drop policy if exists "locked books open for their buyers only" on storage.objects;
create policy "locked books open for their buyers only" on storage.objects
  as restrictive for select to authenticated
  using (
    case when bucket_id in ('book-files', 'book-pages')
      then public.my_book_not_locked(public.book_of_file(bucket_id, name)) else true end
  );
drop policy if exists "locked books open for their buyers only" on public.book_pages;
create policy "locked books open for their buyers only" on public.book_pages
  as restrictive for select to authenticated using (public.my_book_not_locked(book_id));

-- ... and a buyer opens the files of the book they bought, with or without a subscription.
drop policy if exists "buyers open the books they bought" on storage.objects;
create policy "buyers open the books they bought" on storage.objects
  for select to authenticated
  using (
    case when bucket_id in ('book-files', 'book-pages')
      then public.my_book_state(public.book_of_file(bucket_id, name)) = 'open' else false end
  );

-- ---------------------------------------------------------------------------------------------
-- What the library page reads: the section's books in order, with price, lock and «mine».

create or replace function public.book_store() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'slug', p.slug,
      'price_cents', p.price_cents,
      'currency', p.currency,
      'locked', p.locked,
      'owned', public.book_bought((select auth.uid()), b.id),
      'book', public.book_card(b)
    ) order by p.sort, b.title), '[]'::jsonb)
  from public.book_products p
  join public.books b on b.id = p.book_id
  where p.active and b.status = 'published'
$$;

-- ---------------------------------------------------------------------------------------------
-- Buying (the site's server only)

-- 'ok', 'owned', or 'closed' (not in the section, not locked yet, or no price).
create or replace function public.book_can_buy(p_user uuid, p_slug text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v public.book_products%rowtype;
begin
  select p.* into v from public.book_products p
    join public.books b on b.id = p.book_id and b.status = 'published'
   where p.slug = p_slug;
  if not found or p_user is null then return 'closed'; end if;
  if public.book_bought(p_user, v.book_id) then return 'owned'; end if;
  if not v.active or not v.locked or v.price_cents is null then return 'closed'; end if;
  return 'ok';
end $$;

-- A book paid for, once per payment. A sale that was paid is always recorded, even when the book
-- left the section meanwhile.
create or replace function public.book_purchase_grant(
  p_user uuid, p_slug text, p_transaction text, p_environment text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.book_products%rowtype; v_rows integer;
begin
  if p_user is null or p_transaction is null or length(p_transaction) < 4 then
    raise exception 'book_purchase_bad_request';
  end if;
  if p_environment is null or p_environment not in ('live', 'sandbox') then
    raise exception 'book_purchase_bad_environment';
  end if;
  select * into v from public.book_products where slug = p_slug;
  if not found then raise exception 'book_purchase_unknown'; end if;
  insert into public.book_purchases (user_id, book_id, slug, transaction_id, environment)
  values (p_user, v.book_id, v.slug, p_transaction, p_environment)
  on conflict (transaction_id) do nothing;
  get diagnostics v_rows = row_count;
  return jsonb_build_object('granted', v_rows > 0, 'book', v.book_id);
end $$;

-- ---------------------------------------------------------------------------------------------
-- The admin's side (/admin/books, «كتب للبيع»)

create or replace function public.book_store_admin() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.has_role(auth.uid(), 'admin'::public.app_role), false) then
    raise exception 'admin_only' using errcode = '42501';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'book_id', p.book_id, 'slug', p.slug, 'title', b.title, 'alt_title', b.alt_title,
      'cover_path', b.cover_path, 'status', b.status,
      'price_cents', p.price_cents, 'currency', p.currency, 'locked', p.locked, 'active', p.active,
      'in_dodo_test', p.dodo_product_test is not null,
      'in_dodo_live', p.dodo_product_live is not null,
      'sold', (select count(*) from public.book_purchases s
                where s.book_id = p.book_id and s.environment = 'live')
    ) order by p.sort, b.title), '[]'::jsonb)
    from public.book_products p join public.books b on b.id = p.book_id);
end $$;

-- Puts a book in the section, or changes its price, its lock or whether it shows there.
create or replace function public.book_store_save(
  p_book uuid, p_price_cents integer, p_locked boolean, p_active boolean
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.has_role(auth.uid(), 'admin'::public.app_role), false) then
    raise exception 'admin_only' using errcode = '42501';
  end if;
  if not exists (select 1 from public.books where id = p_book) then
    raise exception 'book_store_no_book';
  end if;
  if coalesce(p_locked, false) and p_price_cents is null then
    raise exception 'book_store_needs_price';
  end if;
  insert into public.book_products (book_id, slug, price_cents, locked, active, sort)
  values (p_book, 'book_' || substr(replace(p_book::text, '-', ''), 1, 16), p_price_cents,
    coalesce(p_locked, false), coalesce(p_active, true),
    (select coalesce(max(sort), -1) + 1 from public.book_products))
  on conflict (book_id) do update set
    price_cents = excluded.price_cents, locked = excluded.locked, active = excluded.active,
    updated_at = clock_timestamp();
end $$;

-- Who may call what.
do $$ declare f record; begin
  for f in select oid::regprocedure as signature from pg_proc where pronamespace = 'public'::regnamespace
    and proname in ('book_bought','book_state','book_can_buy','book_purchase_grant','my_book_state',
      'my_book_not_locked','book_of_file','book_store','book_store_admin','book_store_save') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.signature);
    execute format('grant execute on function %s to service_role', f.signature);
  end loop;
end $$;
grant execute on function public.book_store() to anon, authenticated;
grant execute on function public.my_book_state(uuid), public.my_book_not_locked(uuid),
  public.book_of_file(text, text), public.book_store_admin(),
  public.book_store_save(uuid, integer, boolean, boolean) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- The first two books of the section: open as they are today, no price yet. To sell another of
-- our books, add its line here or use /admin/books.
insert into public.book_products (book_id, slug, sort)
select b.id, v.slug, v.sort
from (values
  ('/book-covers/de-woerter-alltag.webp', 'woerter_alltag', 0),
  ('/book-covers/de-woerter-arbeit.webp', 'woerter_arbeit', 1)
) as v (cover, slug, sort)
join public.books b on b.cover_path = v.cover
on conflict do nothing;

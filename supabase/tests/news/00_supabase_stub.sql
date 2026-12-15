-- The few parts of a Supabase database the news inbox migration relies on, for a plain Postgres
-- test database (CI and local). Never applied to the real project.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin;
  end if;
end $$;

create schema if not exists auth;
create or replace function auth.uid() returns uuid
language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create type public.app_role as enum ('admin', 'user');
create table public.user_roles (user_id uuid not null, role public.app_role not null);
create or replace function public.has_role(_user_id uuid, _role public.app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

-- Locked accounts (the real function reads the profile's lock flag).
create table public.locked_accounts (user_id uuid primary key);
create or replace function public.account_active(_user_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select _user_id is not null and not exists (select 1 from public.locked_accounts where user_id = _user_id)
$$;

create schema if not exists storage;
create table storage.buckets (id text primary key, name text not null, public boolean default false);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text not null
);
alter table storage.objects enable row level security;

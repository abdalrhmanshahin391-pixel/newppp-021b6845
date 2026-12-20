-- Same content as supabase/migrations/20261219210000_call_time_top_up.sql.
-- Call time top-ups (Dec 19 2026): extra hours of calls with Uzywa, bought on top of a plan, like
-- the Emith top-up. Safe to run more than once. Needs 20261127200000_voice_board_time.sql and
-- 20261128020000_groq_voice_plan_quotas.sql (call time). The Dodo product columns work as in
-- 20261219200000_dodo_payments.sql (Admin > Plans > "Send plans to Dodo" fills them).
-- * call_time_packs: what is sold. One pack, 'call_hour': one hour of calls for $3 a step, up to
--   20 steps (20 hours) in one payment, as often as the learner likes.
-- * Who may buy (call_time_can_buy): admins, and learners whose paid plan has calls. Books Reader
--   (no calls) and the plans without voice (Uzywa Lite) cannot; neither can the free plan.
-- * call_time_grant(user, pack, payment, environment, quantity): the payment webhook records a
--   purchase once per payment. As for plans and Emith top-ups, only live payments add time.
-- * Bought time is used after the plan's own time of the day (or month) runs out, never expires,
--   and counts only while the learner is on a plan that may buy it. free_talk_budget adds it to
--   availableSeconds / remainingSeconds and says what is left in boughtSeconds;
--   voice_board_charge counts it too. limitSeconds stays the plan's own allowance.
-- * How bought time is counted: call_time_bought_usage keeps, per period (a day or a month), the
--   seconds that went past the plan's allowance in finished calls and whiteboard clips. It is
--   written by triggers when a call closes or a clip is charged (under the caller's lock), so an
--   open call's unused reservation is never taken from bought time.

-- 1) What can be bought. Read by the site's server (the pricing page and the checkout).
create table if not exists public.call_time_packs (
  slug text primary key check (slug ~ '^[a-z0-9_]{3,40}$'),
  name text not null,
  seconds integer not null check (seconds between 60 and 360000),
  price_cents integer not null check (price_cents >= 0),
  currency text not null default 'USD',
  max_quantity integer not null default 20 check (max_quantity between 1 and 100),
  active boolean not null default true,
  sort integer not null default 0,
  dodo_product_test text,
  dodo_product_live text,
  updated_at timestamptz not null default clock_timestamp()
);
grant all on public.call_time_packs to service_role;
alter table public.call_time_packs enable row level security;
revoke all on public.call_time_packs from public, anon, authenticated;
insert into public.call_time_packs (slug, name, seconds, price_cents, currency, max_quantity, sort)
values ('call_hour', 'Call time top-up', 3600, 300, 'USD', 20, 1)
on conflict (slug) do nothing;

-- 2) Every purchase, once per payment.
create table if not exists public.call_time_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  pack_slug text not null,
  seconds integer not null check (seconds > 0),
  quantity integer not null default 1 check (quantity between 1 and 100),
  transaction_id text not null unique,
  environment text not null check (environment in ('live', 'sandbox')),
  created_at timestamptz not null default clock_timestamp()
);
grant all on public.call_time_purchases to service_role;
create index if not exists call_time_purchases_user on public.call_time_purchases (user_id);
alter table public.call_time_purchases enable row level security;
revoke all on public.call_time_purchases from public, anon, authenticated;

-- 3) Bought seconds used, per period (a day 'YYYY-MM-DD' or a month 'YYYY-MM').
create table if not exists public.call_time_bought_usage (
  user_id uuid not null,
  period_key text not null,
  seconds bigint not null default 0 check (seconds >= 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, period_key)
);
grant all on public.call_time_bought_usage to service_role;
alter table public.call_time_bought_usage enable row level security;
revoke all on public.call_time_bought_usage from public, anon, authenticated;

-- A plan that may buy and use call time: paid for, with calls, and not Books Reader.
create or replace function public.call_time_plan_ok(p_plan public.plans) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(p_plan.slug, '') <> 'books_reader'
    and coalesce(p_plan.free_talk_seconds, 0) > 0
    and (coalesce(p_plan.price_cents, 0) > 0 or coalesce(p_plan.yearly_cents, 0) > 0
         or coalesce(p_plan.once_cents, 0) > 0)
$$;

-- May this learner buy call time now (admins always; otherwise the plan they really pay for).
create or replace function public.call_time_can_buy(p_user uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v_plan public.plans%rowtype;
begin
  if p_user is null then return false; end if;
  if coalesce(public.has_role(p_user, 'admin'), false) then return true; end if;
  select * into v_plan from public.plans where slug = public.quota_plan_slug(p_user);
  if not found then return false; end if;
  return public.call_time_plan_ok(v_plan);
end $$;

-- Seconds bought with live payments, all time.
create or replace function public.call_time_bought_total(p_user uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(seconds), 0)::bigint from public.call_time_purchases
   where user_id = p_user and environment = 'live'
$$;

-- Bought seconds left, without what an open call is holding.
create or replace function public.call_time_bought_left(p_user uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select greatest(0, public.call_time_bought_total(p_user)
    - coalesce((select sum(seconds) from public.call_time_bought_usage where user_id = p_user), 0))::bigint
$$;

-- Records what finished calls and clips of one period took past the plan's allowance. Called by
-- the triggers below, inside the caller's per-learner lock. Never takes more than was bought, and
-- never gives back what was already taken.
create or replace function public.call_time_record_use(p_user uuid, p_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_plan public.plans%rowtype; v_used bigint; v_over bigint; v_have bigint; v_left bigint;
begin
  if p_user is null or p_key is null or p_key = 'admin' then return; end if;
  if coalesce(public.has_role(p_user, 'admin'), false) then return; end if;
  select * into v_plan from public.plans where slug = public.quota_plan_slug(p_user);
  if not found or not public.call_time_plan_ok(v_plan) then return; end if;
  select coalesce(sum(charged_seconds), 0) into v_used from public.free_talk_sessions
   where user_id = p_user and period_key = p_key and state = 'closed';
  v_used := v_used + coalesce((select ceil(sum(milliseconds) / 1000.0)::bigint
    from public.voice_board_charges where user_id = p_user and period_key = p_key), 0);
  v_over := v_used - v_plan.free_talk_seconds;
  if v_over <= 0 then return; end if;
  select seconds into v_have from public.call_time_bought_usage
   where user_id = p_user and period_key = p_key;
  v_have := coalesce(v_have, 0);
  if v_over <= v_have then return; end if;
  v_left := public.call_time_bought_left(p_user);
  v_over := least(v_over, v_have + v_left);
  if v_over <= v_have then return; end if;
  insert into public.call_time_bought_usage as u (user_id, period_key, seconds)
  values (p_user, p_key, v_over)
  on conflict (user_id, period_key) do update set seconds = excluded.seconds, updated_at = clock_timestamp();
end $$;

create or replace function public.call_time_after_call() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.state = 'closed' and old.state is distinct from 'closed' then
    perform public.call_time_record_use(new.user_id, new.period_key);
  end if;
  return null;
end $$;

create or replace function public.call_time_after_clip() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.call_time_record_use(new.user_id, new.period_key);
  return null;
end $$;

drop trigger if exists call_time_after_call on public.free_talk_sessions;
create trigger call_time_after_call after update of state on public.free_talk_sessions
  for each row execute function public.call_time_after_call();
drop trigger if exists call_time_after_clip on public.voice_board_charges;
create trigger call_time_after_clip after insert on public.voice_board_charges
  for each row execute function public.call_time_after_clip();

-- 4) Voice time (calls and the whiteboard): the plan's own first, then bought time.
create or replace function public.free_talk_budget(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_plan public.plans%rowtype; v_key text; v_cap integer; v_used bigint; v_board bigint;
  v_active public.free_talk_sessions%rowtype; v_now timestamptz := clock_timestamp();
  v_admin boolean; v_reset timestamptz;
  v_ok boolean := false; v_here bigint := 0; v_other bigint := 0; v_total bigint := 0;
  v_extra bigint := 0; v_bought bigint := 0; v_avail bigint;
begin
  v_admin := coalesce(public.has_role(p_user, 'admin'), false);
  if not v_admin and not exists (select 1 from auth.users where id = p_user and email_confirmed_at is not null) then
    raise exception 'free_talk_email_unverified';
  end if;
  if v_admin then
    v_key := 'admin'; v_cap := null;
  else
    select * into v_plan from public.plans where slug = public.quota_plan_slug(p_user);
    if not found then raise exception 'free_talk_plan_unavailable'; end if;
    v_cap := v_plan.free_talk_seconds;
    if v_plan.free_talk_period = 'lifetime' then
      v_key := 'lifetime';
    elsif v_plan.free_talk_period = 'daily' then
      -- A day in Amman; the key is the date, so a new day starts with the whole allowance.
      v_key := to_char(v_now at time zone 'Asia/Amman', 'YYYY-MM-DD');
      v_reset := (date_trunc('day', v_now at time zone 'Asia/Amman') + interval '1 day') at time zone 'Asia/Amman';
    else
      v_key := to_char(v_now at time zone 'UTC', 'YYYY-MM');
      v_reset := (date_trunc('month', v_now at time zone 'UTC') + interval '1 month') at time zone 'UTC';
    end if;
  end if;
  -- Calls: the whole call by the server's clock (an open call counts all it reserved).
  select coalesce(sum(coalesce(charged_seconds, reserved_seconds)), 0) into v_used
    from public.free_talk_sessions where user_id = p_user and period_key = v_key;
  -- Whiteboard clips: their exact lengths, counted up to the next whole second.
  select coalesce(sum(milliseconds), 0) into v_board
    from public.voice_board_charges where user_id = p_user and period_key = v_key;
  v_used := v_used + ceil(v_board / 1000.0)::bigint;
  select * into v_active from public.free_talk_sessions
    where user_id = p_user and state <> 'closed' and deadline > v_now order by created_at desc limit 1;
  if not v_admin then
    -- Bought time: what this period already took from it, what other periods took, what was bought.
    v_ok := public.call_time_plan_ok(v_plan);
    select coalesce(sum(seconds) filter (where period_key = v_key), 0),
           coalesce(sum(seconds) filter (where period_key <> v_key), 0)
      into v_here, v_other
      from public.call_time_bought_usage where user_id = p_user;
    if v_ok then
      v_total := public.call_time_bought_total(p_user);
      v_extra := greatest(0, v_total - v_other);
      v_bought := greatest(0, v_total - v_other - greatest(v_here, v_used - v_cap));
    else
      -- Off a plan with calls: bought time waits, and what it already gave this period stays given.
      v_extra := v_here;
      v_bought := greatest(0, public.call_time_bought_left(p_user));
    end if;
    v_avail := greatest(0, v_cap - v_used + v_extra);
  end if;
  return jsonb_build_object(
    'unlimited', v_admin,
    'plan', case when v_admin then 'admin' else v_plan.slug end,
    'limitSeconds', v_cap,
    'availableSeconds', case when v_admin then null else v_avail end,
    'remainingSeconds', case when v_admin then null else v_avail
      + case when v_active.period_key = v_key
          then greatest(0, floor(extract(epoch from v_active.deadline - v_now))::integer) else 0 end end,
    'boughtSeconds', case when v_admin then null else v_bought end,
    'boughtUsable', case when v_admin then null else v_ok end,
    'boardSeconds', ceil(v_board / 1000.0)::bigint,
    'enabled', coalesce((select enabled from public.free_talk_config where id), false),
    'period', v_key, 'resetsAt', v_reset, 'serverNow', v_now,
    'activeSessionId', v_active.id, 'activeDeadline', v_active.deadline);
end $$;

-- Charge one spoken whiteboard clip: the plan's time first, then bought time (unchanged otherwise).
create or replace function public.voice_board_charge(p_user uuid,p_ms integer,p_ref text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_budget jsonb; v_key text; v_cap bigint; v_calls bigint; v_board bigint; v_left bigint;
  v_plan public.plans%rowtype; v_extra bigint := 0;
begin
  if p_ms is null or p_ms < 1 or p_ms > 600000 or p_ref is null or length(p_ref) not between 8 and 120 then
    raise exception 'voice_board_invalid';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('free-talk:'||p_user::text,0));
  -- The same clip is never charged twice.
  if exists(select 1 from public.voice_board_charges where ref=p_ref and user_id=p_user) then
    return jsonb_build_object('charged',true,'repeat',true);
  end if;
  if exists(select 1 from public.voice_board_charges where ref=p_ref) then raise exception 'voice_board_invalid'; end if;
  v_budget := public.free_talk_budget(p_user);
  v_key := v_budget->>'period';
  if coalesce((v_budget->>'unlimited')::boolean,false) then
    insert into public.voice_board_charges(user_id,period_key,milliseconds,ref) values(p_user,v_key,p_ms,p_ref);
    return jsonb_build_object('charged',true,'unlimited',true);
  end if;
  v_cap := coalesce((v_budget->>'limitSeconds')::bigint,0)*1000;
  select coalesce(sum(coalesce(charged_seconds,reserved_seconds)),0)*1000 into v_calls from public.free_talk_sessions where user_id=p_user and period_key=v_key;
  select coalesce(sum(milliseconds),0) into v_board from public.voice_board_charges where user_id=p_user and period_key=v_key;
  -- Bought time on top (see free_talk_budget): all of it not taken by other periods, or, off a
  -- plan with calls, only what this period already took.
  if coalesce((v_budget->>'boughtUsable')::boolean,false) then
    v_extra := greatest(0, public.call_time_bought_total(p_user)
      - coalesce((select sum(seconds) from public.call_time_bought_usage where user_id=p_user and period_key<>v_key),0));
  else
    v_extra := coalesce((select seconds from public.call_time_bought_usage where user_id=p_user and period_key=v_key),0);
  end if;
  v_left := v_cap - v_calls - v_board + v_extra*1000;
  if v_left < p_ms then
    return jsonb_build_object('charged',false,'leftMs',greatest(0,v_left),
      'reason',case when v_budget->>'activeSessionId' is not null then 'call' when v_cap=0 and v_extra=0 then 'none' else 'exhausted' end);
  end if;
  insert into public.voice_board_charges(user_id,period_key,milliseconds,ref) values(p_user,v_key,p_ms,p_ref);
  return jsonb_build_object('charged',true,'leftMs',v_left-p_ms);
end $$;

-- 5) A purchase paid for: `quantity` steps of the pack, once per payment.
create or replace function public.call_time_grant(
  p_user uuid, p_pack text, p_transaction text, p_environment text, p_quantity integer default 1
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_pack public.call_time_packs%rowtype; v_rows integer;
begin
  if p_user is null or p_transaction is null or length(p_transaction) < 4 then
    raise exception 'call_time_bad_request';
  end if;
  if p_environment is null or p_environment not in ('live', 'sandbox') then
    raise exception 'call_time_bad_environment';
  end if;
  select * into v_pack from public.call_time_packs where slug = p_pack;
  if not found then raise exception 'call_time_unknown'; end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > v_pack.max_quantity then
    raise exception 'call_time_bad_quantity';
  end if;
  insert into public.call_time_purchases
    (user_id, pack_slug, seconds, quantity, transaction_id, environment)
  values (p_user, v_pack.slug, v_pack.seconds * p_quantity, p_quantity, p_transaction, p_environment)
  on conflict (transaction_id) do nothing;
  get diagnostics v_rows = row_count;
  return jsonb_build_object('granted', v_rows > 0, 'seconds', v_pack.seconds * p_quantity,
    'quantity', p_quantity, 'bought', public.call_time_bought_left(p_user));
end $$;

-- 6) The signed-in learner's own: may they buy, and how much bought time is left.
create or replace function public.call_time_top_up_mine() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'call_time_signed_out'; end if;
  return jsonb_build_object('canBuy', public.call_time_can_buy(auth.uid()),
    'boughtSeconds', public.call_time_bought_left(auth.uid()));
end $$;

-- Server only, except the learner's own status.
do $$ declare f record; begin
  for f in select oid::regprocedure as signature from pg_proc where pronamespace='public'::regnamespace
    and proname in ('call_time_plan_ok','call_time_can_buy','call_time_bought_total','call_time_bought_left',
      'call_time_record_use','call_time_after_call','call_time_after_clip','call_time_grant',
      'free_talk_budget','voice_board_charge') loop
    execute format('revoke all on function %s from public,anon,authenticated',f.signature);
    execute format('grant execute on function %s to service_role',f.signature);
  end loop;
end $$;
revoke all on function public.call_time_top_up_mine() from public, anon;
grant execute on function public.call_time_top_up_mine() to authenticated, service_role;

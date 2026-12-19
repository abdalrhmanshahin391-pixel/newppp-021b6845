-- Emith requests by what each answer really cost (Dec 19 2026).
-- Until now every tool took a fixed number of requests before the model was asked (a page's
-- translation 10, a page's explanation 3, a board in a call 5, everything else 1), whatever the
-- answer cost. From here on one request is worth a fixed amount of the model's real price
-- (emith_meter.request_usd, $0.001), counted in thousandths ("milli"):
-- * emith_hold(tool): the signed-in learner's own, right before the model is asked. It keeps a
--   small amount aside (1 request; a page's translation 2, a page's explanation and a word game
--   1.5), the month's own first, then bought ones. With less than that left it keeps what is left;
--   with nothing left it refuses ('groq_requests_used'). The speed limit counts calls (15 a minute,
--   250 an hour), not requests.
-- * emith_settle(call, user, tokens…, delivered): the site's server only, after the answer. It
--   charges the answer's real tokens at emith_meter's prices: what was kept aside and not used goes
--   back; a dearer answer takes the rest from what is left (never below zero; anything it could not
--   take is written down as unpaid). An answer that failed costs the learner nothing.
-- * emith_board_charge(session, ref, tokens): a board Uzywa writes in a call, charged by the
--   tokens of the board's own text, once per board.
-- * emith_calls: one row per answer (tool, tokens, real cost, what was charged), for the admin page
--   (emith_usage_summary, emith_meter_read / emith_meter_set: admins only).
-- * The month's and bought counters keep thousandths (used_milli); `used` stays the whole number
--   rounded up, so everything that reads it keeps working. The status says what is left to one
--   decimal place.
-- * The older functions (groq_request_take*, emith_board_take) keep working on the same counters,
--   so the site works the same before and after this file is applied.
-- Needs 20261204100000_emith_topups_board_requests.sql. Idempotent: safe to run more than once.

-- Prices (per million tokens, US dollars) and what one request is worth. Admins change them on
-- the admin page (emith_meter_set).
create table if not exists public.emith_meter (
  id boolean primary key default true check (id),
  input_usd_per_m numeric(12,6) not null default 0.33 check (input_usd_per_m >= 0),
  cached_usd_per_m numeric(12,6) not null default 0.17 check (cached_usd_per_m >= 0),
  output_usd_per_m numeric(12,6) not null default 0.71 check (output_usd_per_m >= 0),
  request_usd numeric(12,6) not null default 0.001 check (request_usd > 0),
  prices_read_on date not null default date '2026-12-19',
  updated_at timestamptz not null default clock_timestamp()
);
grant all on public.emith_meter to service_role;
alter table public.emith_meter enable row level security;
revoke all on public.emith_meter from public, anon, authenticated;
insert into public.emith_meter (id) values (true) on conflict (id) do nothing;

-- Thousandths of a request, next to the whole numbers.
alter table public.groq_request_usage add column if not exists used_milli bigint not null default 0;
update public.groq_request_usage set used_milli = used::bigint * 1000 where used_milli = 0 and used > 0;
alter table public.emith_bought_usage add column if not exists used_milli bigint not null default 0;
update public.emith_bought_usage set used_milli = used::bigint * 1000 where used_milli = 0 and used > 0;
alter table public.emith_board_charges add column if not exists amount_milli integer not null default 0;

-- One row per answer.
create table if not exists public.emith_calls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  tool text not null check (tool ~ '^[a-z0-9_]{2,40}$'),
  status text not null default 'held' check (status in ('held', 'settled', 'refunded')),
  unlimited boolean not null default false,
  period text not null,
  held_milli integer not null default 0,
  month_milli integer not null default 0,
  bought_milli integer not null default 0,
  charged_milli integer,
  unpaid_milli integer not null default 0,
  input_tokens integer,
  cached_tokens integer,
  output_tokens integer,
  reasoning_tokens integer,
  model_calls smallint,
  cost_usd numeric(14,8),
  created_at timestamptz not null default clock_timestamp(),
  settled_at timestamptz
);
grant all on public.emith_calls to service_role;
create index if not exists emith_calls_created on public.emith_calls (created_at desc);
create index if not exists emith_calls_user on public.emith_calls (user_id, created_at desc);
alter table public.emith_calls enable row level security;
revoke all on public.emith_calls from public, anon, authenticated;
grant select on public.emith_calls to authenticated;
drop policy if exists "Admins read Emith calls" on public.emith_calls;
create policy "Admins read Emith calls" on public.emith_calls for select to authenticated
  using (coalesce(public.has_role(auth.uid(), 'admin'), false));

-- What an answer costs, in dollars and in thousandths of a request.
create or replace function public.emith_cost_usd(p_input bigint, p_cached bigint, p_output bigint)
returns numeric
language sql stable security definer set search_path = '' as $$
  select (
      greatest(greatest(coalesce(p_input, 0), 0) - greatest(coalesce(p_cached, 0), 0), 0) * m.input_usd_per_m
    + least(greatest(coalesce(p_cached, 0), 0), greatest(coalesce(p_input, 0), 0)) * m.cached_usd_per_m
    + greatest(coalesce(p_output, 0), 0) * m.output_usd_per_m
  ) / 1000000.0
  from public.emith_meter m where m.id
$$;

create or replace function public.emith_milli_for(p_input bigint, p_cached bigint, p_output bigint)
returns integer
language sql stable security definer set search_path = '' as $$
  select least(1000000, ceil(public.emith_cost_usd(p_input, p_cached, p_output) / m.request_usd * 1000))::integer
  from public.emith_meter m where m.id
$$;

-- Add (or, negative, give back) thousandths to a learner's month or bought counter.
create or replace function public.emith_add_month(p_user uuid, p_period text, p_milli bigint)
returns bigint
language sql security definer set search_path = '' as $$
  insert into public.groq_request_usage as u (user_id, period, used, used_milli)
  values (p_user, p_period, ceil(greatest(p_milli, 0) / 1000.0)::integer, greatest(p_milli, 0))
  on conflict (user_id, period) do update
    set used_milli = greatest(0, u.used_milli + p_milli),
        used = ceil(greatest(0, u.used_milli + p_milli) / 1000.0)::integer,
        updated_at = clock_timestamp()
  returning used_milli
$$;

create or replace function public.emith_add_bought(p_user uuid, p_milli bigint)
returns bigint
language sql security definer set search_path = '' as $$
  insert into public.emith_bought_usage as b (user_id, used, used_milli)
  values (p_user, ceil(greatest(p_milli, 0) / 1000.0)::integer, greatest(p_milli, 0))
  on conflict (user_id) do update
    set used_milli = greatest(0, b.used_milli + p_milli),
        used = ceil(greatest(0, b.used_milli + p_milli) / 1000.0)::integer,
        updated_at = clock_timestamp()
  returning used_milli
$$;

-- Bought requests left, in thousandths and (rounded down) whole.
create or replace function public.emith_bought_left_milli(p_user uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select greatest(0::bigint,
    coalesce((select sum(requests)::bigint * 1000 from public.emith_pack_purchases
              where user_id = p_user and environment = 'live'), 0)
    - coalesce((select used_milli from public.emith_bought_usage where user_id = p_user), 0))
$$;

create or replace function public.emith_bought_left(p_user uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select floor(public.emith_bought_left_milli(p_user) / 1000.0)::integer
$$;

-- This month's own left, in thousandths; null when the plan has no cap.
create or replace function public.emith_month_left_milli(p_user uuid, p_period text, p_cap integer)
returns bigint
language sql stable security definer set search_path = '' as $$
  select case when p_cap is null then null else greatest(0::bigint, p_cap::bigint * 1000
    - coalesce((select used_milli from public.groq_request_usage
                where user_id = p_user and period = p_period), 0)) end
$$;

-- The speed limit, for `calls` calls at once (15 a minute, 250 an hour); records them.
create or replace function public.emith_rate_take(p_user uuid, p_calls integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_per_minute integer := (public.groq_request_rate_limits()->>'perMinute')::integer;
  v_per_hour integer := (public.groq_request_rate_limits()->>'perHour')::integer;
  v_minute integer; v_hour integer; v_oldest timestamptz; v_wait integer;
begin
  delete from public.groq_request_log where user_id = p_user and at <= v_now - interval '1 hour';
  select count(*) filter (where at > v_now - interval '1 minute'), count(*)
    into v_minute, v_hour
    from public.groq_request_log where user_id = p_user;
  if v_minute + p_calls > v_per_minute or v_hour + p_calls > v_per_hour then
    if v_minute + p_calls > v_per_minute then
      select at into v_oldest from public.groq_request_log
        where user_id = p_user and at > v_now - interval '1 minute'
        order by at offset greatest(0, v_minute + p_calls - v_per_minute - 1) limit 1;
      v_wait := ceil(extract(epoch from (coalesce(v_oldest, v_now) + interval '1 minute' - v_now)));
    end if;
    if v_hour + p_calls > v_per_hour then
      select at into v_oldest from public.groq_request_log where user_id = p_user
        order by at offset greatest(0, v_hour + p_calls - v_per_hour - 1) limit 1;
      v_wait := greatest(coalesce(v_wait, 0),
        ceil(extract(epoch from (coalesce(v_oldest, v_now) + interval '1 hour' - v_now)))::integer);
    end if;
    raise exception 'groq_requests_slow_down' using detail = greatest(1, v_wait)::text;
  end if;
  insert into public.groq_request_log (user_id, at) select p_user, v_now from generate_series(1, p_calls);
end $$;

-- What is kept aside before the model is asked, by tool (thousandths of a request).
create or replace function public.emith_hold_size(p_tool text) returns integer
language sql immutable set search_path = '' as $$
  select case p_tool
    when 'page_translate' then 2000
    when 'page_explain' then 1500
    when 'word_game' then 1500
    else 1000 end
$$;

-- Before the model is asked: keep a little aside (see the top of this file).
create or replace function public.emith_hold_for(p_user uuid, p_tool text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_period text := to_char(v_now at time zone 'Asia/Amman', 'YYYY-MM');
  v_hold integer := public.emith_hold_size(p_tool);
  v_slug text; v_cap integer; v_month bigint; v_bought bigint;
  v_m integer := 0; v_b integer := 0; v_id uuid;
begin
  if p_user is null then raise exception 'groq_requests_signed_out'; end if;
  if p_tool is null or p_tool !~ '^[a-z0-9_]{2,40}$' then raise exception 'emith_bad_tool'; end if;
  if coalesce(public.has_role(p_user, 'admin'), false) then
    insert into public.emith_calls (user_id, tool, unlimited, period)
      values (p_user, p_tool, true, v_period) returning id into v_id;
    return jsonb_build_object('id', v_id, 'unlimited', true, 'held', 0);
  end if;
  -- One request of an account at a time from here on, so simultaneous ones are counted in turn.
  perform pg_advisory_xact_lock(hashtextextended('groq_request_take:' || p_user::text, 0));
  perform public.emith_rate_take(p_user, 1);
  v_slug := public.quota_plan_slug(p_user);
  select max_groq_requests into v_cap from public.plans where slug = v_slug;
  if not found then raise exception 'groq_requests_unavailable'; end if;
  v_month := public.emith_month_left_milli(p_user, v_period, v_cap);
  v_bought := public.emith_bought_left_milli(p_user);
  if v_month is not null and v_month + v_bought <= 0 then raise exception 'groq_requests_used'; end if;
  v_m := case when v_month is null then v_hold else least(v_hold, v_month) end;
  v_b := least(v_hold - v_m, v_bought);
  if v_m > 0 then perform public.emith_add_month(p_user, v_period, v_m); end if;
  if v_b > 0 then perform public.emith_add_bought(p_user, v_b); end if;
  insert into public.emith_calls (user_id, tool, period, held_milli, month_milli, bought_milli)
    values (p_user, p_tool, v_period, v_m + v_b, v_m, v_b) returning id into v_id;
  return jsonb_build_object('id', v_id, 'unlimited', false, 'held', v_m + v_b);
end $$;

-- The signed-in learner's own.
create or replace function public.emith_hold(p_tool text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'groq_requests_signed_out'; end if;
  return public.emith_hold_for(auth.uid(), p_tool);
end $$;

-- After the answer: charge its real tokens (see the top of this file). Once per call.
create or replace function public.emith_settle(
  p_call uuid, p_user uuid, p_input integer, p_cached integer, p_output integer,
  p_reasoning integer, p_model_calls integer, p_delivered boolean
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_call public.emith_calls%rowtype;
  v_period text := to_char(clock_timestamp() at time zone 'Asia/Amman', 'YYYY-MM');
  v_known boolean := p_input is not null or p_output is not null;
  v_cost numeric; v_actual integer; v_diff integer;
  v_rb integer := 0; v_rm integer := 0; v_em integer := 0; v_eb integer := 0; v_unpaid integer := 0;
  v_cap integer; v_month bigint; v_bought bigint;
begin
  if p_call is null or p_user is null then raise exception 'emith_call_unknown'; end if;
  perform pg_advisory_xact_lock(hashtextextended('groq_request_take:' || p_user::text, 0));
  select * into v_call from public.emith_calls where id = p_call and user_id = p_user for update;
  if not found then raise exception 'emith_call_unknown'; end if;
  if v_call.status <> 'held' then
    return jsonb_build_object('repeated', true, 'charged', v_call.charged_milli, 'unpaid', v_call.unpaid_milli);
  end if;
  v_cost := case when v_known then public.emith_cost_usd(p_input, p_cached, p_output) else null end;
  -- A delivered answer whose tokens could not be read keeps what was set aside.
  v_actual := case when not coalesce(p_delivered, false) then 0
                   when v_known then public.emith_milli_for(p_input, p_cached, p_output)
                   else v_call.held_milli end;
  if v_call.unlimited then
    v_actual := 0;
  else
    v_diff := v_actual - v_call.held_milli;
    if v_diff < 0 then
      -- Give back what was not used: bought ones first, then the month it was taken from.
      v_rb := least(-v_diff, v_call.bought_milli);
      v_rm := -v_diff - v_rb;
      if v_rb > 0 then perform public.emith_add_bought(p_user, -v_rb); end if;
      if v_rm > 0 then perform public.emith_add_month(p_user, v_call.period, -v_rm); end if;
    elsif v_diff > 0 then
      -- A dearer answer: the rest from what is left now, never below zero.
      select max_groq_requests into v_cap from public.plans where slug = public.quota_plan_slug(p_user);
      v_month := public.emith_month_left_milli(p_user, v_period, v_cap);
      v_bought := public.emith_bought_left_milli(p_user);
      v_em := case when v_month is null then v_diff else least(v_diff, v_month) end;
      v_eb := least(v_diff - v_em, v_bought);
      v_unpaid := v_diff - v_em - v_eb;
      if v_em > 0 then perform public.emith_add_month(p_user, v_period, v_em); end if;
      if v_eb > 0 then perform public.emith_add_bought(p_user, v_eb); end if;
    end if;
  end if;
  update public.emith_calls set
    status = case when coalesce(p_delivered, false) then 'settled' else 'refunded' end,
    charged_milli = v_actual - v_unpaid,
    unpaid_milli = v_unpaid,
    month_milli = month_milli - v_rm + v_em,
    bought_milli = bought_milli - v_rb + v_eb,
    input_tokens = p_input, cached_tokens = p_cached, output_tokens = p_output,
    reasoning_tokens = p_reasoning,
    model_calls = least(greatest(coalesce(p_model_calls, 0), 0), 20),
    cost_usd = v_cost,
    settled_at = clock_timestamp()
  where id = p_call;
  return jsonb_build_object('repeated', false, 'charged', v_actual - v_unpaid, 'unpaid', v_unpaid);
end $$;

-- A board in a call, by the tokens of its own text, once per board. It takes only what is left:
-- a board already written is never refused. 'boardsOff' says nothing is left.
create or replace function public.emith_board_charge_milli(p_session uuid, p_ref text, p_milli integer,
  p_tokens integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_period text := to_char(v_now at time zone 'Asia/Amman', 'YYYY-MM');
  v_user uuid; v_cap integer; v_month bigint; v_bought bigint;
  v_m integer := 0; v_b integer := 0; v_taken integer; v_admin boolean;
begin
  if p_milli is null or p_milli < 0 or p_milli > 20000 then raise exception 'groq_requests_bad_amount'; end if;
  if p_ref is null or length(p_ref) < 8 or length(p_ref) > 120 then
    raise exception 'emith_board_bad_ref';
  end if;
  select user_id into v_user from public.free_talk_sessions where id = p_session;
  if v_user is null then raise exception 'emith_board_no_session'; end if;
  v_admin := coalesce(public.has_role(v_user, 'admin'), false);
  perform pg_advisory_xact_lock(hashtextextended('groq_request_take:' || v_user::text, 0));
  select amount_milli into v_taken from public.emith_board_charges where ref = p_ref;
  if v_admin then
    if v_taken is null then
      insert into public.emith_board_charges (ref, user_id, session_id, amount, amount_milli)
        values (p_ref, v_user, p_session, 0, 0);
      insert into public.emith_calls (user_id, tool, status, unlimited, period, charged_milli,
          output_tokens, model_calls, cost_usd, settled_at)
        values (v_user, 'call_board', 'settled', true, v_period, 0, p_tokens, 0,
          case when p_tokens is null then null else public.emith_cost_usd(0, 0, p_tokens) end, v_now);
    end if;
    return jsonb_build_object('unlimited', true, 'taken', 0, 'takenMilli', 0, 'left', null,
      'bought', null, 'boardsOff', false, 'repeated', v_taken is not null);
  end if;
  select max_groq_requests into v_cap from public.plans where slug = public.quota_plan_slug(v_user);
  if not found then v_cap := 0; end if;
  v_month := public.emith_month_left_milli(v_user, v_period, v_cap);
  v_bought := public.emith_bought_left_milli(v_user);
  if v_taken is null then
    v_m := case when v_month is null then p_milli else least(p_milli, v_month) end;
    v_b := least(p_milli - v_m, v_bought);
    if v_m > 0 then perform public.emith_add_month(v_user, v_period, v_m); end if;
    if v_b > 0 then perform public.emith_add_bought(v_user, v_b); end if;
    insert into public.emith_board_charges (ref, user_id, session_id, amount, amount_milli)
      values (p_ref, v_user, p_session, least(20, ceil((v_m + v_b) / 1000.0))::integer, v_m + v_b);
    insert into public.emith_calls (user_id, tool, status, period, held_milli, month_milli,
        bought_milli, charged_milli, unpaid_milli, output_tokens, model_calls, cost_usd, settled_at)
      values (v_user, 'call_board', 'settled', v_period, 0, v_m, v_b, v_m + v_b,
        p_milli - v_m - v_b, p_tokens, 0,
        case when p_tokens is null then null else public.emith_cost_usd(0, 0, p_tokens) end, v_now);
    v_month := case when v_month is null then null else v_month - v_m end;
    v_bought := v_bought - v_b;
  end if;
  return jsonb_build_object('unlimited', false,
    'taken', ceil(coalesce(v_taken, v_m + v_b) / 1000.0)::integer,
    'takenMilli', coalesce(v_taken, v_m + v_b),
    'left', case when v_month is null then null else floor(v_month / 1000.0)::integer end,
    'bought', floor(v_bought / 1000.0)::integer,
    'boardsOff', v_month is not null and v_month + v_bought <= 0,
    'repeated', v_taken is not null);
end $$;

create or replace function public.emith_board_charge(p_session uuid, p_ref text, p_tokens integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_tokens is null or p_tokens < 0 or p_tokens > 20000 then raise exception 'groq_requests_bad_amount'; end if;
  return public.emith_board_charge_milli(p_session, p_ref, public.emith_milli_for(0, 0, p_tokens), p_tokens);
end $$;

-- The older call: whole requests (kept for a site that has not been published yet).
create or replace function public.emith_board_take(p_session uuid, p_ref text, p_amount integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_amount is null or p_amount < 1 or p_amount > 20 then raise exception 'groq_requests_bad_amount'; end if;
  return public.emith_board_charge_milli(p_session, p_ref, p_amount * 1000, null);
end $$;

-- The older take: whole requests, all or none (kept for a site that has not been published yet).
create or replace function public.groq_request_take_for(p_user uuid, p_amount integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_period text := to_char(v_now at time zone 'Asia/Amman', 'YYYY-MM');
  v_reset timestamptz := (date_trunc('month', v_now at time zone 'Asia/Amman') + interval '1 month') at time zone 'Asia/Amman';
  v_slug text; v_cap integer; v_month bigint; v_bought bigint; v_need integer;
  v_m integer; v_b integer;
begin
  if p_user is null then raise exception 'groq_requests_signed_out'; end if;
  if p_amount is null or p_amount < 1 or p_amount > 20 then
    raise exception 'groq_requests_bad_amount';
  end if;
  if coalesce(public.has_role(p_user, 'admin'), false) then
    return jsonb_build_object('unlimited', true, 'plan', 'admin', 'used', null, 'limit', null,
      'left', null, 'bought', null, 'period', v_period, 'resetsAt', v_reset, 'taken', p_amount);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('groq_request_take:' || p_user::text, 0));
  perform public.emith_rate_take(p_user, 1);
  v_slug := public.quota_plan_slug(p_user);
  select max_groq_requests into v_cap from public.plans where slug = v_slug;
  if not found then raise exception 'groq_requests_unavailable'; end if;
  v_need := p_amount * 1000;
  v_month := public.emith_month_left_milli(p_user, v_period, v_cap);
  v_bought := public.emith_bought_left_milli(p_user);
  v_m := case when v_month is null then v_need else least(v_need, v_month) end;
  v_b := v_need - v_m;
  if v_b > v_bought then raise exception 'groq_requests_used'; end if;
  if v_m > 0 then perform public.emith_add_month(p_user, v_period, v_m); end if;
  if v_b > 0 then perform public.emith_add_bought(p_user, v_b); end if;
  return public.groq_request_status_for(p_user) || jsonb_build_object('taken', p_amount);
end $$;

-- What is left this month, and of bought requests, without taking any. `left` and `bought` are
-- rounded down to one decimal place, `used` up; the thousandths come with them.
create or replace function public.groq_request_status_for(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_period text := to_char(v_now at time zone 'Asia/Amman', 'YYYY-MM');
  v_reset timestamptz := (date_trunc('month', v_now at time zone 'Asia/Amman') + interval '1 month') at time zone 'Asia/Amman';
  v_slug text; v_cap integer; v_used bigint; v_left bigint; v_bought bigint;
begin
  if p_user is null then raise exception 'groq_requests_signed_out'; end if;
  if coalesce(public.has_role(p_user, 'admin'), false) then
    return jsonb_build_object('unlimited', true, 'plan', 'admin', 'used', null, 'limit', null,
      'left', null, 'bought', null, 'period', v_period, 'resetsAt', v_reset);
  end if;
  v_slug := public.quota_plan_slug(p_user);
  select max_groq_requests into v_cap from public.plans where slug = v_slug;
  if not found then raise exception 'groq_requests_unavailable'; end if;
  v_used := coalesce((select used_milli from public.groq_request_usage
                      where user_id = p_user and period = v_period), 0);
  v_left := public.emith_month_left_milli(p_user, v_period, v_cap);
  v_bought := public.emith_bought_left_milli(p_user);
  return jsonb_build_object('unlimited', false, 'plan', v_slug,
    'used', (ceil(v_used / 100.0) / 10.0)::numeric(12,1), 'usedMilli', v_used,
    'limit', v_cap,
    'left', case when v_left is null then null else (floor(v_left / 100.0) / 10.0)::numeric(12,1) end,
    'leftMilli', v_left,
    'bought', (floor(v_bought / 100.0) / 10.0)::numeric(12,1), 'boughtMilli', v_bought,
    'period', v_period, 'resetsAt', v_reset);
end $$;

-- Admins: prices and what one request is worth.
create or replace function public.emith_meter_read() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v public.emith_meter%rowtype;
begin
  if not coalesce(public.has_role(auth.uid(), 'admin'), false) then raise exception 'emith_admin_only'; end if;
  select * into v from public.emith_meter where id;
  return jsonb_build_object('inputPerM', v.input_usd_per_m, 'cachedPerM', v.cached_usd_per_m,
    'outputPerM', v.output_usd_per_m, 'requestUsd', v.request_usd,
    'pricesReadOn', v.prices_read_on, 'updatedAt', v.updated_at);
end $$;

create or replace function public.emith_meter_set(p_input numeric, p_cached numeric, p_output numeric,
  p_request_usd numeric, p_read_on date)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.has_role(auth.uid(), 'admin'), false) then raise exception 'emith_admin_only'; end if;
  if p_input is null or p_cached is null or p_output is null or p_request_usd is null
     or p_input < 0 or p_cached < 0 or p_output < 0 or p_input > 100 or p_cached > 100 or p_output > 100
     or p_request_usd <= 0 or p_request_usd > 1 then
    raise exception 'emith_meter_bad_value';
  end if;
  update public.emith_meter set input_usd_per_m = p_input, cached_usd_per_m = p_cached,
    output_usd_per_m = p_output, request_usd = p_request_usd,
    prices_read_on = coalesce(p_read_on, prices_read_on), updated_at = clock_timestamp()
  where id;
  return public.emith_meter_read();
end $$;

-- Admins: what Emith's answers really used and cost since a time, by tool.
create or replace function public.emith_usage_summary(p_since timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(public.has_role(auth.uid(), 'admin'), false) then raise exception 'emith_admin_only'; end if;
  return coalesce((
    select jsonb_agg(row_to_json(t) order by t.cost_usd desc nulls last, t.tool)
    from (
      select tool,
        count(*) as calls,
        count(*) filter (where status = 'settled') as delivered,
        count(*) filter (where status = 'refunded') as failed,
        count(*) filter (where status = 'held') as open,
        count(distinct user_id) as learners,
        coalesce(sum(input_tokens), 0) as input_tokens,
        coalesce(sum(cached_tokens), 0) as cached_tokens,
        coalesce(sum(output_tokens), 0) as output_tokens,
        coalesce(sum(reasoning_tokens), 0) as reasoning_tokens,
        coalesce(sum(cost_usd), 0) as cost_usd,
        coalesce(sum(charged_milli), 0) as charged_milli,
        coalesce(sum(unpaid_milli), 0) as unpaid_milli,
        coalesce(sum(held_milli) filter (where status = 'held'), 0) as open_milli
      from public.emith_calls
      where created_at >= coalesce(p_since, clock_timestamp() - interval '30 days')
      group by tool
    ) t), '[]'::jsonb);
end $$;

-- Who may call what. The learner's own: emith_hold, and the older groq_request_take(_many) and
-- groq_request_status (unchanged). Everything that gives back or charges by tokens: the server only.
revoke all on function public.emith_cost_usd(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.emith_cost_usd(bigint, bigint, bigint) to service_role;
revoke all on function public.emith_milli_for(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.emith_milli_for(bigint, bigint, bigint) to service_role;
revoke all on function public.emith_add_month(uuid, text, bigint) from public, anon, authenticated;
grant execute on function public.emith_add_month(uuid, text, bigint) to service_role;
revoke all on function public.emith_add_bought(uuid, bigint) from public, anon, authenticated;
grant execute on function public.emith_add_bought(uuid, bigint) to service_role;
revoke all on function public.emith_bought_left_milli(uuid) from public, anon, authenticated;
grant execute on function public.emith_bought_left_milli(uuid) to service_role;
revoke all on function public.emith_bought_left(uuid) from public, anon, authenticated;
grant execute on function public.emith_bought_left(uuid) to service_role;
revoke all on function public.emith_month_left_milli(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.emith_month_left_milli(uuid, text, integer) to service_role;
revoke all on function public.emith_rate_take(uuid, integer) from public, anon, authenticated;
grant execute on function public.emith_rate_take(uuid, integer) to service_role;
revoke all on function public.emith_hold_size(text) from public, anon;
grant execute on function public.emith_hold_size(text) to authenticated, service_role;
revoke all on function public.emith_hold_for(uuid, text) from public, anon, authenticated;
grant execute on function public.emith_hold_for(uuid, text) to service_role;
revoke all on function public.emith_hold(text) from public, anon;
grant execute on function public.emith_hold(text) to authenticated, service_role;
revoke all on function public.emith_settle(uuid, uuid, integer, integer, integer, integer, integer, boolean)
  from public, anon, authenticated;
grant execute on function public.emith_settle(uuid, uuid, integer, integer, integer, integer, integer, boolean)
  to service_role;
revoke all on function public.emith_board_charge_milli(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.emith_board_charge_milli(uuid, text, integer, integer) to service_role;
revoke all on function public.emith_board_charge(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.emith_board_charge(uuid, text, integer) to service_role;
revoke all on function public.emith_board_take(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.emith_board_take(uuid, text, integer) to service_role;
revoke all on function public.groq_request_take_for(uuid, integer) from public, anon, authenticated;
grant execute on function public.groq_request_take_for(uuid, integer) to service_role;
revoke all on function public.groq_request_status_for(uuid) from public, anon, authenticated;
grant execute on function public.groq_request_status_for(uuid) to service_role;
revoke all on function public.emith_usage_summary(timestamptz) from public, anon;
grant execute on function public.emith_usage_summary(timestamptz) to authenticated, service_role;
revoke all on function public.emith_meter_read() from public, anon;
grant execute on function public.emith_meter_read() to authenticated, service_role;
revoke all on function public.emith_meter_set(numeric, numeric, numeric, numeric, date) from public, anon;
grant execute on function public.emith_meter_set(numeric, numeric, numeric, numeric, date) to authenticated, service_role;

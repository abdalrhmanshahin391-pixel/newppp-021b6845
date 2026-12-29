-- A free start for every account (Dec 28 2026, the owner's rule): 10 minutes of calls and 15 Emith
-- requests, once per account, and every service open without a plan. Nobody is stopped for having no
-- plan; only what is used up stops: the minutes stop calls and spoken whiteboards, the requests stop
-- Emith's written answers. It replaces the "subscribers only" rule of 20261218190000.
--
-- "For now": all of it is a setting of the free plan (slug 'starter'), changed in Admin > Plans or
-- with one update, with no new release:
-- * plans.free_talk_seconds (600) and free_talk_period ('lifetime': one allowance per account);
-- * plans.max_groq_requests (15) and the new plans.emith_period ('lifetime': once per account;
--   'monthly': back on the 1st, as every paid plan);
-- * the new plans.services_open (true: an account on this plan opens every service). Set it to false
--   and the services are for subscribers only again.
--
-- What it means for accounts that are already there: every account without a proven paid plan has it,
-- old or new, once. Free call minutes used before Dec 18 2026 (the older 10 minutes) count. Paid plans
-- keep their own minutes and requests. An account that moves to a plan without calls keeps the free
-- minutes it has not used.
--
-- Publish the site first, then run this file: the older site refuses these accounts on its server.
-- Needs 20261218190000, 20261219210000 and 20261224100000. Safe to run more than once.
-- Same content as drizzle/migrations/0089_free_start_for_everyone.sql.

begin;

do $guard$
begin
  if to_regprocedure('public.emith_test_period(uuid)') is null
     or to_regprocedure('public.call_time_plan_ok(public.plans)') is null then
    raise exception 'Run 20261219210000_call_time_top_up.sql and 20261224100000_emith_admin_test.sql first.';
  end if;
end
$guard$;

alter table public.plans add column if not exists emith_period text not null default 'monthly';
alter table public.plans add column if not exists services_open boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'plans_emith_period_check') then
    alter table public.plans add constraint plans_emith_period_check
      check (emith_period in ('monthly', 'lifetime'));
  end if;
end $$;

-- 1) The period a plan's Emith requests are counted in: the month (Amman), or 'lifetime' when they
--    are given once per account.
create or replace function public.emith_plan_period(p_slug text, p_at timestamptz) returns text
language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.plans where slug = p_slug and emith_period = 'lifetime')
    then 'lifetime' else to_char(p_at at time zone 'Asia/Amman', 'YYYY-MM') end
$$;

-- 2) Emith requests: the functions of 20261224100000_emith_admin_test.sql with only the plan's
--    period added (emith_plan_period), and what is kept aside for the lecture tools.

-- Before the model is asked.
create or replace function public.emith_hold_for(p_user uuid, p_tool text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_period text := to_char(v_now at time zone 'Asia/Amman', 'YYYY-MM');
  v_hold integer := public.emith_hold_size(p_tool);
  v_slug text; v_cap integer; v_month bigint; v_bought bigint;
  v_m integer := 0; v_b integer := 0; v_id uuid;
  v_test text := public.emith_test_period(p_user);
begin
  if p_user is null then raise exception 'groq_requests_signed_out'; end if;
  if p_tool is null or p_tool !~ '^[a-z0-9_]{2,40}$' then raise exception 'emith_bad_tool'; end if;
  if v_test is null and coalesce(public.has_role(p_user, 'admin'), false) then
    insert into public.emith_calls (user_id, tool, unlimited, period)
      values (p_user, p_tool, true, v_period) returning id into v_id;
    return jsonb_build_object('id', v_id, 'unlimited', true, 'held', 0);
  end if;
  -- One request of an account at a time from here on, so simultaneous ones are counted in turn.
  perform pg_advisory_xact_lock(hashtextextended('groq_request_take:' || p_user::text, 0));
  perform public.emith_rate_take(p_user, 1);
  if v_test is not null then
    v_period := v_test;
    v_cap := public.emith_test_cap();
  else
    v_slug := public.quota_plan_slug(p_user);
    select max_groq_requests into v_cap from public.plans where slug = v_slug;
    if not found then raise exception 'groq_requests_unavailable'; end if;
    v_period := public.emith_plan_period(v_slug, v_now);
  end if;
  v_month := public.emith_month_left_milli(p_user, v_period, v_cap);
  v_bought := case when v_test is null then public.emith_bought_left_milli(p_user) else 0 end;
  if v_month is not null and v_month + v_bought <= 0 then raise exception 'groq_requests_used' using detail = v_period; end if;
  v_m := case when v_month is null then v_hold else least(v_hold, v_month) end;
  v_b := least(v_hold - v_m, v_bought);
  if v_m > 0 then perform public.emith_add_month(p_user, v_period, v_m); end if;
  if v_b > 0 then perform public.emith_add_bought(p_user, v_b); end if;
  insert into public.emith_calls (user_id, tool, period, held_milli, month_milli, bought_milli)
    values (p_user, p_tool, v_period, v_m + v_b, v_m, v_b) returning id into v_id;
  return jsonb_build_object('id', v_id, 'unlimited', false, 'held', v_m + v_b);
end $$;

-- After the answer.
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
  v_slug text; v_cap integer; v_month bigint; v_bought bigint;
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
      if public.emith_is_test_period(v_call.period) then
        -- An answer asked for in a test is charged to that same test, also after it was left.
        v_period := v_call.period;
        v_cap := public.emith_test_cap();
      else
        v_slug := public.quota_plan_slug(p_user);
        select max_groq_requests into v_cap from public.plans where slug = v_slug;
        v_period := public.emith_plan_period(v_slug, clock_timestamp());
      end if;
      v_month := public.emith_month_left_milli(p_user, v_period, v_cap);
      v_bought := case when public.emith_is_test_period(v_call.period) then 0
                       else public.emith_bought_left_milli(p_user) end;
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

-- A board in a call.
create or replace function public.emith_board_charge_milli(p_session uuid, p_ref text, p_milli integer,
  p_tokens integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_period text := to_char(v_now at time zone 'Asia/Amman', 'YYYY-MM');
  v_user uuid; v_slug text; v_cap integer; v_month bigint; v_bought bigint;
  v_m integer := 0; v_b integer := 0; v_taken integer; v_admin boolean;
  v_test text;
begin
  if p_milli is null or p_milli < 0 or p_milli > 20000 then raise exception 'groq_requests_bad_amount'; end if;
  if p_ref is null or length(p_ref) < 8 or length(p_ref) > 120 then
    raise exception 'emith_board_bad_ref';
  end if;
  select user_id into v_user from public.free_talk_sessions where id = p_session;
  if v_user is null then raise exception 'emith_board_no_session'; end if;
  v_test := public.emith_test_period(v_user);
  v_admin := v_test is null and coalesce(public.has_role(v_user, 'admin'), false);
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
  if v_test is not null then
    v_period := v_test;
    v_cap := public.emith_test_cap();
  else
    v_slug := public.quota_plan_slug(v_user);
    select max_groq_requests into v_cap from public.plans where slug = v_slug;
    if not found then v_cap := 0; end if;
    v_period := public.emith_plan_period(v_slug, v_now);
  end if;
  v_month := public.emith_month_left_milli(v_user, v_period, v_cap);
  v_bought := case when v_test is null then public.emith_bought_left_milli(v_user) else 0 end;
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

-- The older take: whole requests.
create or replace function public.groq_request_take_for(p_user uuid, p_amount integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_period text := to_char(v_now at time zone 'Asia/Amman', 'YYYY-MM');
  v_reset timestamptz := (date_trunc('month', v_now at time zone 'Asia/Amman') + interval '1 month') at time zone 'Asia/Amman';
  v_slug text; v_cap integer; v_month bigint; v_bought bigint; v_need integer;
  v_m integer; v_b integer;
  v_test text := public.emith_test_period(p_user);
begin
  if p_user is null then raise exception 'groq_requests_signed_out'; end if;
  if p_amount is null or p_amount < 1 or p_amount > 20 then
    raise exception 'groq_requests_bad_amount';
  end if;
  if v_test is null and coalesce(public.has_role(p_user, 'admin'), false) then
    return jsonb_build_object('unlimited', true, 'plan', 'admin', 'used', null, 'limit', null,
      'left', null, 'bought', null, 'period', v_period, 'resetsAt', v_reset, 'taken', p_amount);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('groq_request_take:' || p_user::text, 0));
  perform public.emith_rate_take(p_user, 1);
  if v_test is not null then
    v_period := v_test;
    v_cap := public.emith_test_cap();
  else
    v_slug := public.quota_plan_slug(p_user);
    select max_groq_requests into v_cap from public.plans where slug = v_slug;
    if not found then raise exception 'groq_requests_unavailable'; end if;
    v_period := public.emith_plan_period(v_slug, v_now);
  end if;
  v_need := p_amount * 1000;
  v_month := public.emith_month_left_milli(p_user, v_period, v_cap);
  v_bought := case when v_test is null then public.emith_bought_left_milli(p_user) else 0 end;
  v_m := case when v_month is null then v_need else least(v_need, v_month) end;
  v_b := v_need - v_m;
  if v_b > v_bought then raise exception 'groq_requests_used' using detail = v_period; end if;
  if v_m > 0 then perform public.emith_add_month(p_user, v_period, v_m); end if;
  if v_b > 0 then perform public.emith_add_bought(p_user, v_b); end if;
  return public.groq_request_status_for(p_user) || jsonb_build_object('taken', p_amount);
end $$;

-- What is left. Requests given once do not come back, so there is no date (resetsAt is null).
create or replace function public.groq_request_status_for(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_period text := to_char(v_now at time zone 'Asia/Amman', 'YYYY-MM');
  v_reset timestamptz := (date_trunc('month', v_now at time zone 'Asia/Amman') + interval '1 month') at time zone 'Asia/Amman';
  v_slug text; v_cap integer; v_used bigint; v_left bigint; v_bought bigint;
  v_test text := public.emith_test_period(p_user);
begin
  if p_user is null then raise exception 'groq_requests_signed_out'; end if;
  if v_test is not null then
    v_cap := public.emith_test_cap();
    v_left := public.emith_month_left_milli(p_user, v_test, v_cap);
    v_used := v_cap::bigint * 1000 - v_left;
    return jsonb_build_object('unlimited', false, 'plan', 'admin',
      'used', (ceil(v_used / 100.0) / 10.0)::numeric(12,1), 'usedMilli', v_used,
      'limit', v_cap,
      'left', (floor(v_left / 100.0) / 10.0)::numeric(12,1), 'leftMilli', v_left,
      'bought', 0, 'boughtMilli', 0, 'period', v_test, 'resetsAt', null,
      'test', public.emith_test_report(p_user, v_test));
  end if;
  if coalesce(public.has_role(p_user, 'admin'), false) then
    return jsonb_build_object('unlimited', true, 'plan', 'admin', 'used', null, 'limit', null,
      'left', null, 'bought', null, 'period', v_period, 'resetsAt', v_reset);
  end if;
  v_slug := public.quota_plan_slug(p_user);
  select max_groq_requests into v_cap from public.plans where slug = v_slug;
  if not found then raise exception 'groq_requests_unavailable'; end if;
  v_period := public.emith_plan_period(v_slug, v_now);
  if v_period = 'lifetime' then v_reset := null; end if;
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

-- The tools outside Emith's own model, counted only without a plan: an answer about a whole lecture or
-- file is long, so more is kept aside for it (what is not used goes back).
create or replace function public.emith_hold_size(p_tool text) returns integer
language sql immutable set search_path = '' as $$
  select case p_tool
    when 'lecture' then 5000
    when 'card_import' then 2000
    when 'page_translate' then 2000
    when 'page_explain' then 1500
    when 'word_game' then 1500
    else 1000 end
$$;

-- 3) Call minutes. What an account has used of the minutes given once: finished calls and
--    whiteboard clips (an open call is not finished, so it does not end the allowance it is on).
create or replace function public.free_talk_once_used(p_user uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(charged_seconds) from public.free_talk_sessions
      where user_id = p_user and period_key = 'lifetime' and state = 'closed'), 0)::bigint
    + coalesce((select ceil(sum(milliseconds) / 1000.0)::bigint from public.voice_board_charges
      where user_id = p_user and period_key = 'lifetime'), 0)
$$;

-- The function of 20261219210000_call_time_top_up.sql with only that added.
create or replace function public.free_talk_budget(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_plan public.plans%rowtype; v_key text; v_cap integer; v_used bigint; v_board bigint;
  v_active public.free_talk_sessions%rowtype; v_now timestamptz := clock_timestamp();
  v_admin boolean; v_reset timestamptz;
  v_ok boolean := false; v_here bigint := 0; v_other bigint := 0; v_total bigint := 0;
  v_extra bigint := 0; v_bought bigint := 0; v_avail bigint;
  v_period text; v_free integer;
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
    v_period := v_plan.free_talk_period;
    -- A plan without calls (Uzywa Lite, Books Reader) does not take away the free minutes the
    -- account still has: they stay until they are used, then the plan's own 0 applies.
    if v_cap = 0 and v_plan.slug <> 'starter' then
      select p.free_talk_seconds into v_free from public.plans p
        where p.slug = 'starter' and p.free_talk_period = 'lifetime';
      if coalesce(v_free, 0) > public.free_talk_once_used(p_user) then
        v_cap := v_free; v_period := 'lifetime';
      end if;
    end if;
    if v_period = 'lifetime' then
      v_key := 'lifetime';
    elsif v_period = 'daily' then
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

-- 4) Who may open the services: admins, a proven paid plan, a running offer (as before), and every
--    account on a plan whose services are open.
create or replace function public.service_access(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_ok boolean := false;
begin
  if p_user is null then return false; end if;
  if coalesce(public.has_role(p_user, 'admin'::public.app_role), false) then return true; end if;
  select p.services_open
      or coalesce(p.price_cents, 0) > 0 or coalesce(p.yearly_cents, 0) > 0 or coalesce(p.once_cents, 0) > 0
    into v_ok
    from public.plans p
   where p.slug = public.quota_plan_slug(p_user);
  if coalesce(v_ok, false) then return true; end if;
  return exists (
    select 1 from public.toolkit_claims c
     where c.user_id = p_user
       and c.offer_id is not null
       and (c.expires_at is null or c.expires_at > clock_timestamp())
  );
end $$;

-- 5) The free plan. The study tools that cost nothing to run (flashcards, to-do, calendar,
--    classrooms) have no cap; the ones that ask an AI model take Emith requests (the site's server).
update public.plans set
  free_talk_seconds = 600,
  free_talk_period = 'lifetime',
  rita_voice_minutes_monthly = 10,
  max_groq_requests = 15,
  emith_period = 'lifetime',
  services_open = true,
  max_flashcards = null,
  max_todo_tasks = null,
  max_calendar_items = null,
  max_groups = null,
  max_ai_questions = null,
  max_all_in_one_lectures = null,
  max_all_in_one_questions = null,
  todo_full = true,
  rich_cards = true,
  feature_ai_import = true,
  feature_all_in_one = true,
  feature_lecture_qgen = true,
  feature_review = true,
  feature_whiteboard = true,
  updated_at = now()
where slug = 'starter';

-- Server only.
do $$ declare f record; begin
  for f in select oid::regprocedure as signature from pg_proc where pronamespace = 'public'::regnamespace
    and proname in ('emith_plan_period', 'free_talk_once_used', 'emith_hold_for', 'emith_settle',
      'emith_board_charge_milli', 'groq_request_take_for', 'groq_request_status_for',
      'emith_hold_size', 'free_talk_budget', 'service_access') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.signature);
    execute format('grant execute on function %s to service_role', f.signature);
  end loop;
end $$;

commit;

notify pgrst, 'reload schema';

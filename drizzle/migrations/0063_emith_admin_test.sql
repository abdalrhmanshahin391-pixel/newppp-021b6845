-- Admins: 500 Emith requests in place of unlimited, to see what each request takes (Dec 24 2026).
-- A button beside the top bar's counter switches an admin's own account between "unlimited" and a
-- test of 500 requests. In the test every answer is held, settled and refused by the very functions
-- a learner's answers go through (same real tokens, same prices, same speed limit), so what it takes
-- is what it would take from a learner.
-- * emith_admin_tests: one row per admin who used it (server only). Every switch to 500 is a new run
--   with a fresh 500; pressing 500 twice does not start again. Leaving the test keeps its numbers.
-- * A run is counted in groq_request_usage under its own period ('test-1', 'test-2', ...), never the
--   month's, so an account that stops being an admin finds its month untouched. Bought requests are
--   not used in a test.
-- * emith_admin_test_set(on): the signed-in admin's own account only; anyone else is refused
--   ('emith_admin_only') and nothing is written. A row of someone who is no longer an admin counts
--   for nothing.
-- * groq_request_status() says, in a test, what the last answer took and really cost, and the run's
--   totals ('test'). A learner's answer is exactly as before.
-- * Call time is not part of it: an admin's calls stay without a limit. The boards written in a call
--   do take from the 500, as they do for a learner.
-- * The admin page's "charged to learners" leaves tests out.
-- The functions below are those of 20261219140000_emith_token_metering.sql with only the test added.
-- Needs that file. No learner's plan, purchase or counter is changed. Safe to run more than once.

do $guard$
begin
  if to_regclass('public.emith_calls') is null then
    raise exception 'شغّل أول ملف 20261219140000_emith_token_metering.sql، وبعده هالملف.';
  end if;
end
$guard$;

create table if not exists public.emith_admin_tests (
  user_id uuid primary key,
  active boolean not null default false,
  run integer not null default 0 check (run >= 0),
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.emith_admin_tests enable row level security;
revoke all on public.emith_admin_tests from public, anon, authenticated;
grant all on public.emith_admin_tests to service_role;

-- How many requests a test starts with.
create or replace function public.emith_test_cap() returns integer
language sql immutable set search_path = '' as $$ select 500 $$;

create or replace function public.emith_is_test_period(p_period text) returns boolean
language sql immutable set search_path = '' as $$ select coalesce(p_period, '') like 'test-%' $$;

-- The running test's own period; null for every learner, and for an admin without a limit.
create or replace function public.emith_test_period(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select 'test-' || t.run from public.emith_admin_tests t
  where t.user_id = p_user and t.active and coalesce(public.has_role(p_user, 'admin'), false)
$$;

-- A run so far: the last finished answer, and the totals. Costs are the model's real tokens at the
-- prices on the admin page (emith_meter); an answer that failed takes nothing but still cost.
create or replace function public.emith_test_report(p_user uuid, p_period text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'answers', (select count(*) from public.emith_calls
      where user_id = p_user and period = p_period and status = 'settled'),
    'costUsd', (select coalesce(sum(cost_usd), 0) from public.emith_calls
      where user_id = p_user and period = p_period),
    'last', (select jsonb_build_object('tool', c.tool, 'delivered', c.status = 'settled',
        'takenMilli', coalesce(c.charged_milli, 0), 'costUsd', c.cost_usd, 'at', c.settled_at)
      from public.emith_calls c
      where c.user_id = p_user and c.period = p_period and c.status <> 'held'
      order by c.settled_at desc nulls last, c.created_at desc limit 1))
$$;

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
  end if;
  v_month := public.emith_month_left_milli(p_user, v_period, v_cap);
  v_bought := case when v_test is null then public.emith_bought_left_milli(p_user) else 0 end;
  if v_month is not null and v_month + v_bought <= 0 then raise exception 'groq_requests_used'; end if;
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
      if public.emith_is_test_period(v_call.period) then
        -- An answer asked for in a test is charged to that same test, also after it was left.
        v_period := v_call.period;
        v_cap := public.emith_test_cap();
      else
        select max_groq_requests into v_cap from public.plans where slug = public.quota_plan_slug(p_user);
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
  v_user uuid; v_cap integer; v_month bigint; v_bought bigint;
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
    select max_groq_requests into v_cap from public.plans where slug = public.quota_plan_slug(v_user);
    if not found then v_cap := 0; end if;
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
  end if;
  v_need := p_amount * 1000;
  v_month := public.emith_month_left_milli(p_user, v_period, v_cap);
  v_bought := case when v_test is null then public.emith_bought_left_milli(p_user) else 0 end;
  v_m := case when v_month is null then v_need else least(v_need, v_month) end;
  v_b := v_need - v_m;
  if v_b > v_bought then raise exception 'groq_requests_used'; end if;
  if v_m > 0 then perform public.emith_add_month(p_user, v_period, v_m); end if;
  if v_b > 0 then perform public.emith_add_bought(p_user, v_b); end if;
  return public.groq_request_status_for(p_user) || jsonb_build_object('taken', p_amount);
end $$;

-- What is left.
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

-- The admin page's summary.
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
        coalesce(sum(charged_milli) filter (where not public.emith_is_test_period(period)), 0) as charged_milli,
        coalesce(sum(unpaid_milli) filter (where not public.emith_is_test_period(period)), 0) as unpaid_milli,
        coalesce(sum(held_milli) filter (where status = 'held'
          and not public.emith_is_test_period(period)), 0) as open_milli
      from public.emith_calls
      where created_at >= coalesce(p_since, clock_timestamp() - interval '30 days')
      group by tool
    ) t), '[]'::jsonb);
end $$;

-- The switch: the signed-in admin's own account, nobody else's.
create or replace function public.emith_admin_test_set(p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'groq_requests_signed_out'; end if;
  if not coalesce(public.has_role(v_user, 'admin'), false) then raise exception 'emith_admin_only'; end if;
  if p_on is null then raise exception 'emith_test_bad_value'; end if;
  -- Between two answers, never in the middle of counting one.
  perform pg_advisory_xact_lock(hashtextextended('groq_request_take:' || v_user::text, 0));
  insert into public.emith_admin_tests as t (user_id, active, run)
    values (v_user, p_on, case when p_on then 1 else 0 end)
  on conflict (user_id) do update set
    run = t.run + case when p_on and not t.active then 1 else 0 end,
    active = p_on, updated_at = clock_timestamp();
  return public.groq_request_status_for(v_user);
end $$;

-- Who may call what: only the switch is for a signed-in person (it checks the role itself).
revoke all on function public.emith_test_cap()
  from public, anon, authenticated;
grant execute on function public.emith_test_cap() to service_role;
revoke all on function public.emith_is_test_period(text)
  from public, anon, authenticated;
grant execute on function public.emith_is_test_period(text) to service_role;
revoke all on function public.emith_test_period(uuid)
  from public, anon, authenticated;
grant execute on function public.emith_test_period(uuid) to service_role;
revoke all on function public.emith_test_report(uuid, text)
  from public, anon, authenticated;
grant execute on function public.emith_test_report(uuid, text) to service_role;
revoke all on function public.emith_hold_for(uuid, text)
  from public, anon, authenticated;
grant execute on function public.emith_hold_for(uuid, text) to service_role;
revoke all on function public.emith_settle(uuid, uuid, integer, integer, integer, integer, integer, boolean)
  from public, anon, authenticated;
grant execute on function public.emith_settle(uuid, uuid, integer, integer, integer, integer, integer, boolean) to service_role;
revoke all on function public.emith_board_charge_milli(uuid, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.emith_board_charge_milli(uuid, text, integer, integer) to service_role;
revoke all on function public.groq_request_take_for(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.groq_request_take_for(uuid, integer) to service_role;
revoke all on function public.groq_request_status_for(uuid)
  from public, anon, authenticated;
grant execute on function public.groq_request_status_for(uuid) to service_role;
revoke all on function public.emith_usage_summary(timestamptz) from public, anon;
grant execute on function public.emith_usage_summary(timestamptz) to authenticated, service_role;
revoke all on function public.emith_admin_test_set(boolean) from public, anon;
grant execute on function public.emith_admin_test_set(boolean) to authenticated, service_role;

notify pgrst, 'reload schema';

// Uses an already-installed PGlite runtime, explicitly supplied by the caller. No network or production connection.
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
let db, parallel, parallelBoard, parallelTake;
const isolatedUrl = process.env.FREE_TALK_TEST_DATABASE_URL;
if (isolatedUrl) {
  const url = new URL(isolatedUrl);
  if (
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    url.pathname !== "/uzyra_free_talk_test"
  )
    throw new Error("Refusing a non-isolated database target");
  const { default: postgres } = await import("postgres");
  const pool = postgres(isolatedUrl, { max: 4, onnotice: () => {} });
  const connection = await pool.reserve();
  db = {
    query: async (text, args) => ({ rows: await connection.unsafe(text, args ?? []) }),
    exec: (sql) => connection.unsafe(sql).simple(),
    close: async () => {
      connection.release();
      await pool.end();
    },
  };
  parallel = (u, s) => pool.unsafe(`select public.free_talk_reserve('${id(u)}','${id(s)}')`);
  parallelBoard = (u, ms, ref) =>
    pool.unsafe(`select public.voice_board_charge('${id(u)}',${ms},'${ref}')->>'charged' as c`);
  parallelTake = (u) =>
    pool.unsafe(`select public.groq_request_take_for('${id(u)}')->>'used' as c`);
} else {
  if (!process.env.PGLITE_MODULE)
    throw new Error(
      "Supply an existing PGLITE_MODULE or an explicitly isolated FREE_TALK_TEST_DATABASE_URL",
    );
  const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE).href);
  db = new PGlite();
}
let checks = 0;
const exec = (sql, args) =>
  !args && sql.trim().slice(0, -1).includes(";") ? db.exec(sql) : db.query(sql, args);
const expect = async (sql, value = true) => {
  const r = await exec(sql);
  assert.deepEqual(Object.values(r.rows[0])[0], value, sql);
  checks++;
};
const denied = async (sql, code) => {
  await assert.rejects(
    () => exec(sql),
    (e) => e.message.includes(code),
  );
  checks++;
};
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const reserve = (u, s) => exec(`select public.free_talk_reserve('${id(u)}','${id(s)}')`);
try {
  await db.exec(
    await readFile(new URL("../supabase/tests/free-talk-fixture.sql", import.meta.url), "utf8"),
  );
  const migration = await readFile(
    new URL("../supabase/migrations/20261118010000_free_talk_time_budget.sql", import.meta.url),
    "utf8",
  );
  await db.exec(migration);
  await db.exec(migration);
  checks++;
  for (let n = 1; n <= 8; n++)
    await exec("insert into auth.users values($1,case when $2 then now() else null end)", [
      id(n),
      n !== 8,
    ]);
  await exec(
    `insert into public.user_roles values('${id(1)}','admin'); insert into public.user_plans values('${id(3)}','pro'),('${id(4)}','pro');`,
  );
  for (let n = 11; n <= 35; n++)
    await exec("insert into public.rita_v3_sessions values($1,$2)", [
      id(n),
      id(n === 13 ? 2 : n === 14 ? 8 : n === 15 ? 1 : 2),
    ]);
  await denied(`select public.free_talk_reserve('${id(2)}','${id(11)}')`, "free_talk_not_enabled");
  await exec("update public.free_talk_config set enabled=true");
  await expect(`select (public.free_talk_budget('${id(1)}')->>'unlimited')::boolean`);
  await expect(`select (public.free_talk_budget('${id(2)}')->>'remainingSeconds')::int`, 600);
  await denied(`select public.free_talk_budget('${id(8)}')`, "free_talk_email_unverified");
  await denied(`select public.free_talk_budget('${id(3)}')`, "free_talk_payment_unverified");
  await exec(
    `insert into public.subscriptions values('${id(4)}','pro','active',now()+interval '1 day','sandbox')`,
  );
  await denied(`select public.free_talk_budget('${id(4)}')`, "free_talk_payment_unverified");
  await exec("update public.subscriptions set environment='live'");
  await expect(`select (public.free_talk_budget('${id(4)}')->>'limitSeconds')::int`, 21600);
  await denied(
    `select public.free_talk_reserve('${id(3)}','${id(11)}')`,
    "free_talk_session_owner",
  );
  const attempts = await Promise.allSettled([
    (parallel ?? reserve)(2, 11),
    (parallel ?? reserve)(2, 12),
  ]);
  assert.equal(attempts.filter((x) => x.status === "fulfilled").length, 1);
  checks++;
  const live = attempts[0].status === "fulfilled" ? 11 : 12;
  await denied(
    `select public.free_talk_reserve('${id(2)}','${id(live)}')`,
    "free_talk_session_replayed",
  );
  await denied(
    `delete from public.rita_v3_sessions where id='${id(live)}'`,
    "violates foreign key constraint",
  );
  await exec(`select public.free_talk_claim('${id(live)}')`);
  await denied(`select public.free_talk_claim('${id(live)}')`, "free_talk_invalid_lease");
  await exec(`select public.free_talk_close('${id(2)}','${id(live)}')`);
  await expect(`select public.free_talk_bind('${id(live)}','late-worker')`, false);
  await denied(
    `select public.free_talk_reserve('${id(2)}','${id(13)}')`,
    "free_talk_already_active",
  );
  await exec(
    `select public.free_talk_settle('${id(live)}'); select public.free_talk_settle('${id(live)}')`,
  );
  await expect(`select (public.free_talk_budget('${id(2)}')->>'remainingSeconds')::int`, 600);
  await reserve(2, 13);
  await exec(
    `select public.free_talk_claim('${id(13)}');select public.free_talk_bind('${id(13)}','worker');`,
  );
  await exec(
    `update public.free_talk_sessions set created_at=clock_timestamp()-interval '600 seconds',deadline=clock_timestamp()-interval '0.01 seconds' where id='${id(13)}'`,
  );
  await denied(`select public.free_talk_reserve('${id(2)}','${id(16)}')`, "free_talk_exhausted");
  await exec(`select public.free_talk_settle('${id(13)}')`);
  await expect(`select charged_seconds from public.free_talk_sessions where id='${id(13)}'`, 600);
  await reserve(1, 15);
  await expect(`select reserved_seconds from public.free_talk_sessions where id='${id(15)}'`, 3600);
  for (const role of ["anon", "authenticated"]) {
    await exec("set role " + role);
    await denied(`select public.free_talk_budget('${id(1)}')`, "permission denied");
    await denied("select * from public.free_talk_sessions", "permission denied");
    await denied(`select public.activate_user_plan('${id(2)}','ultimate')`, "permission denied");
    await exec("reset role");
  }
  await expect(`select public.free_talk_close('${id(2)}','${id(15)}') is null`);
  await denied(
    `select public.free_talk_reserve('${id(8)}','${id(14)}')`,
    "free_talk_email_unverified",
  );
  for (let n = 60; n <= 66; n++)
    await exec("insert into public.rita_v3_sessions values($1,$2)", [id(n), id(5)]);
  for (let n = 60; n < 66; n++) {
    await reserve(5, n);
    await exec(`select public.free_talk_close('${id(5)}','${id(n)}')`);
    await denied(`select public.free_talk_claim('${id(n)}')`, "free_talk_invalid_lease");
  }
  await denied(
    `select public.free_talk_reserve('${id(5)}','${id(66)}')`,
    "free_talk_start_rate_limit",
  );
  await expect(
    `select bool_and(not has_function_privilege('authenticated',oid,'EXECUTE') and not has_function_privilege('anon',oid,'EXECUTE') and has_function_privilege('service_role',oid,'EXECUTE')) from pg_proc where pronamespace='public'::regnamespace and proname like 'free_talk_%'`,
  );
  await exec(`insert into public.rita_v3_sessions values('${id(41)}','${id(4)}')`);
  await exec(
    `insert into public.free_talk_sessions(id,user_id,period_key,reserved_seconds,charged_seconds,created_at,deadline,state,room_name) values('${id(41)}','${id(4)}','2000-01',3600,3600,'2000-01-01','2000-01-01 01:00Z','closed','old-month')`,
  );
  await expect(`select (public.free_talk_budget('${id(4)}')->>'remainingSeconds')::int`, 21600);
  await exec(`delete from auth.users where id='${id(1)}'`);
  await expect(`select count(*)::int from public.free_talk_sessions where user_id='${id(1)}'`, 0);
  // One budget for every call, renewed each day (20261126180000_daily_voice_budget.sql).
  const daily = await readFile(
    new URL("../supabase/migrations/20261126180000_daily_voice_budget.sql", import.meta.url),
    "utf8",
  );
  await db.exec(daily);
  await db.exec(daily);
  await exec(`insert into auth.users values('${id(70)}',now())`);
  for (const n of [71, 72, 73])
    await exec(`insert into public.rita_v3_sessions values('${id(n)}','${id(70)}')`);
  await exec(
    "update public.plans set free_talk_seconds=1800,free_talk_period='daily' where slug='starter'",
  );
  await expect(
    `select public.free_talk_budget('${id(70)}')->>'period' = to_char(now() at time zone 'Asia/Amman','YYYY-MM-DD')`,
  );
  await expect(`select (public.free_talk_budget('${id(70)}')->>'remainingSeconds')::int`, 1800);
  await expect(
    `select (public.free_talk_budget('${id(70)}')->>'resetsAt')::timestamptz = (date_trunc('day',now() at time zone 'Asia/Amman')+interval '1 day') at time zone 'Asia/Amman'`,
  );
  // Free talk switched off: a lesson call still gets its time, a free conversation does not.
  await exec("update public.free_talk_config set enabled=false");
  await denied(`select public.free_talk_reserve('${id(70)}','${id(71)}')`, "free_talk_not_enabled");
  await expect(
    `select (public.free_talk_reserve('${id(70)}','${id(72)}',false)->>'reservedSeconds')::int`,
    1800,
  );
  // Yesterday's calls do not count today.
  await exec(
    `update public.free_talk_sessions set state='closed',charged_seconds=1800,period_key='2000-01-01' where id='${id(72)}'`,
  );
  await expect(`select (public.free_talk_budget('${id(70)}')->>'remainingSeconds')::int`, 1800);
  // Today's calls do.
  await exec(
    `update public.free_talk_sessions set period_key=to_char(now() at time zone 'Asia/Amman','YYYY-MM-DD') where id='${id(72)}'`,
  );
  await denied(
    `select public.free_talk_reserve('${id(70)}','${id(73)}',false)`,
    "free_talk_exhausted",
  );
  await expect(
    `select bool_and(not has_function_privilege('authenticated',oid,'EXECUTE') and has_function_privilege('service_role',oid,'EXECUTE')) from pg_proc where pronamespace='public'::regnamespace and proname like 'free_talk_%'`,
  );
  // Groq requests a month (20261126190000_groq_request_quota.sql).
  const groq = await readFile(
    new URL("../supabase/migrations/20261126190000_groq_request_quota.sql", import.meta.url),
    "utf8",
  );
  await db.exec(groq);
  await db.exec(groq);
  await exec("update public.plans set max_groq_requests=2 where slug='starter'");
  await exec(`insert into auth.users values('${id(90)}',now())`);
  await expect(`select (public.groq_request_take_for('${id(90)}')->>'used')::int`, 1);
  await expect(`select (public.groq_request_take_for('${id(90)}')->>'used')::int`, 2);
  await denied(`select public.groq_request_take_for('${id(90)}')`, "groq_requests_used");
  // Last month's requests do not count this month.
  await exec(`update public.groq_request_usage set period='2000-01' where user_id='${id(90)}'`);
  await expect(`select (public.groq_request_take_for('${id(90)}')->>'used')::int`, 1);
  // A paid plan with no payment evidence gets the free cap.
  await exec(
    `insert into public.user_plans values('${id(70)}','ultimate') on conflict(user_id) do update set plan_slug='ultimate'`,
  );
  await exec("update public.plans set max_groq_requests=1000 where slug='ultimate'");
  await expect(`select (public.groq_request_take_for('${id(70)}')->>'limit')::int`, 2);
  await expect(
    `select not has_function_privilege('authenticated','public.groq_request_take_for(uuid)','EXECUTE') and has_function_privilege('authenticated','public.groq_request_take()','EXECUTE') and not has_table_privilege('authenticated','public.groq_request_usage','SELECT')`,
  );
  // One voice time for calls and the whiteboard (20261127200000_voice_board_time.sql).
  const board = await readFile(
    new URL("../supabase/migrations/20261127200000_voice_board_time.sql", import.meta.url),
    "utf8",
  );
  await db.exec(board);
  await db.exec(board);
  await expect("select enabled from public.free_talk_config");
  await exec(
    "update public.plans set free_talk_seconds=120,free_talk_period='daily' where slug='starter'",
  );
  for (const n of [100, 101, 102, 103])
    await exec(`insert into auth.users values('${id(n)}',now())`);
  for (const [s, u] of [
    [201, 100],
    [202, 101],
    [203, 102],
  ])
    await exec(`insert into public.rita_v3_sessions values('${id(s)}','${id(u)}')`);
  const charge = (u, ms, ref, field = "charged") =>
    `select public.voice_board_charge('${id(u)}',${ms},'${ref}')->>'${field}'`;
  const left = (u) => `select (public.free_talk_budget('${id(u)}')->>'remainingSeconds')::int`;
  // A clip takes its exact length; the total counts up to the next second.
  await expect(left(100), 120);
  await expect(charge(100, 30500, "board-test-001", "leftMs"), "89500");
  await expect(left(100), 89);
  // The same clip is never charged twice, and another account cannot reuse its id.
  await expect(charge(100, 30500, "board-test-001", "repeat"), "true");
  await expect(
    `select count(*)::int from public.voice_board_charges where user_id='${id(100)}'`,
    1,
  );
  await denied(charge(101, 1000, "board-test-001"), "voice_board_invalid");
  // Never below zero: a clip longer than what is left is refused, exactly the rest is fine.
  await expect(charge(100, 89501, "board-test-002", "reason"), "exhausted");
  await expect(charge(100, 89500, "board-test-003"), "true");
  await expect(left(100), 0);
  await expect(charge(100, 1, "board-test-004", "reason"), "exhausted");
  await denied(`select public.free_talk_reserve('${id(100)}','${id(201)}')`, "free_talk_exhausted");
  // An open call holds all the time; after it ends, the board gets only what the call left.
  await expect(
    `select (public.free_talk_reserve('${id(101)}','${id(202)}')->>'reservedSeconds')::int`,
    120,
  );
  await expect(charge(101, 1000, "board-test-101", "reason"), "call");
  await exec(
    `select public.free_talk_claim('${id(202)}');select public.free_talk_bind('${id(202)}','call');`,
  );
  await exec(
    `update public.free_talk_sessions set created_at=clock_timestamp()-interval '39.2 seconds' where id='${id(202)}'`,
  );
  await exec(`select public.free_talk_settle('${id(202)}')`);
  await expect(`select charged_seconds from public.free_talk_sessions where id='${id(202)}'`, 40);
  await expect(charge(101, 80000, "board-test-102", "leftMs"), "0");
  await expect(charge(101, 1, "board-test-103", "reason"), "exhausted");
  // Board first: a call then only gets the rest.
  await exec(charge(102, 59001, "board-test-201"));
  await expect(
    `select (public.free_talk_reserve('${id(102)}','${id(203)}')->>'reservedSeconds')::int`,
    60,
  );
  // Simultaneous clips cannot both take the last seconds.
  const race = await Promise.allSettled(
    [1, 2, 3].map((n) =>
      parallelBoard
        ? parallelBoard(103, 70000, `board-race-00${n}`)
        : exec(charge(103, 70000, `board-race-00${n}`)),
    ),
  );
  assert.equal(
    race.filter(
      (r) =>
        r.status === "fulfilled" && Object.values(r.value.rows?.[0] ?? r.value[0])[0] === "true",
    ).length,
    1,
  );
  checks++;
  await denied(charge(103, 0, "board-test-501"), "voice_board_invalid");
  await denied(charge(103, 600001, "board-test-502"), "voice_board_invalid");
  // Yesterday's clips do not count today.
  await exec(
    `update public.voice_board_charges set period_key='2000-01-01' where user_id='${id(100)}'`,
  );
  await expect(left(100), 120);
  for (const role of ["anon", "authenticated"]) {
    await exec("set role " + role);
    await denied(charge(100, 10, "board-test-601"), "permission denied");
    await denied("select * from public.voice_board_charges", "permission denied");
    await exec("reset role");
  }
  // One plan rule for requests and voice time (20261128020000_groq_voice_plan_quotas.sql).
  const quotas = await readFile(
    new URL("../supabase/migrations/20261128020000_groq_voice_plan_quotas.sql", import.meta.url),
    "utf8",
  );
  await db.exec(quotas);
  await db.exec(quotas);
  // Plans without a number get one; numbers already set are kept.
  await expect("select max_groq_requests from public.plans where slug='pro'", 1000);
  await expect("select max_groq_requests from public.plans where slug='starter'", 2);
  await expect("select count(*)::int from public.plans where max_groq_requests is null", 0);
  for (let n = 300; n <= 307; n++) await exec(`insert into auth.users values('${id(n)}',now())`);
  await exec(`insert into public.user_roles values('${id(300)}','admin')`);
  const take = (u, field = "used") =>
    `select public.groq_request_take_for('${id(u)}')->>'${field}'`;
  const status = (u, field = "used") =>
    `select public.groq_request_status_for('${id(u)}')->>'${field}'`;
  const plan = (u) => `select public.quota_plan_slug('${id(u)}')`;
  // Admin: no limit on either, nothing counted.
  await expect(take(300, "unlimited"), "true");
  await expect(status(300, "unlimited"), "true");
  await expect(`select count(*)::int from public.groq_request_usage where user_id='${id(300)}'`, 0);
  await expect(`select public.free_talk_budget('${id(300)}')->>'unlimited'`, "true");
  // A plan's number is exact, and reading what is left takes nothing.
  await exec("update public.plans set max_groq_requests=3 where slug='starter'");
  await expect(status(301), "0");
  await expect(take(301, "left"), "2");
  await exec(take(301));
  await exec(take(301));
  await denied(take(301), "groq_requests_used");
  await expect(status(301), "3");
  await expect(status(301), "3");
  await expect(status(301, "left"), "0");
  // A new month starts empty.
  await exec(`update public.groq_request_usage set period='2000-01' where user_id='${id(301)}'`);
  await expect(status(301), "0");
  // A paid plan without proof gets the free plan for both (no voice error any more).
  await exec(`insert into public.user_plans values('${id(302)}','pro')`);
  await expect(plan(302), "starter");
  await expect(status(302, "limit"), "3");
  await expect(`select public.free_talk_budget('${id(302)}')->>'plan'`, "starter");
  // Test payments never count; a live, active subscription does.
  await exec(
    `insert into public.subscriptions values('${id(302)}','pro','active',now()+interval '20 days','sandbox')`,
  );
  await expect(plan(302), "starter");
  await exec(
    `insert into public.subscriptions values('${id(302)}','pro','active',now()+interval '20 days','live')`,
  );
  await expect(plan(302), "pro");
  await expect(take(302, "limit"), "1000");
  await expect(`select public.free_talk_budget('${id(302)}')->>'plan'`, "pro");
  const live302 = `update public.subscriptions set %s where user_id='${id(302)}' and environment='live'`;
  // One day of grace for a late renewal message, not two.
  await exec(live302.replace("%s", "current_period_end=now()-interval '12 hours'"));
  await expect(plan(302), "pro");
  await exec(live302.replace("%s", "current_period_end=now()-interval '2 days'"));
  await expect(plan(302), "starter");
  await exec(
    live302.replace("%s", "current_period_end=now()+interval '20 days',status='past_due'"),
  );
  await expect(plan(302), "starter");
  await exec(live302.replace("%s", "status='canceled'"));
  await expect(plan(302), "starter");
  await exec(live302.replace("%s", "status='trialing'"));
  await expect(plan(302), "pro");
  await exec(live302.replace("%s", "plan_slug='study'"));
  await expect(plan(302), "starter");
  // An admin grant counts while it is in force.
  await exec(`insert into public.user_plans values('${id(303)}','ultimate')`);
  await exec(
    `insert into public.manual_plan_grants(user_id,plan_slug) values('${id(303)}','ultimate')`,
  );
  await expect(plan(303), "ultimate");
  await exec(`update public.manual_plan_grants set revoked_at=now() where user_id='${id(303)}'`);
  await expect(plan(303), "starter");
  await exec(
    `update public.manual_plan_grants set revoked_at=null,starts_at=now()-interval '1 day',expires_at=now()-interval '1 minute' where user_id='${id(303)}'`,
  );
  await expect(plan(303), "starter");
  // A one-time purchase counts when it was live.
  await exec(`insert into public.user_plans values('${id(304)}','boost')`);
  await exec(`insert into public.plan_credit_grants values('${id(304)}','boost','sandbox')`);
  await expect(plan(304), "starter");
  await exec(`insert into public.plan_credit_grants values('${id(304)}','boost','live')`);
  await expect(plan(304), "boost");
  // A plan that no longer exists: the free plan. A plan with 0 requests: none.
  await exec(`insert into public.user_plans values('${id(305)}','ghost')`);
  await expect(plan(305), "starter");
  await exec(
    "insert into public.plans(slug,price_cents,max_groq_requests) values('zero',0,0) on conflict do nothing",
  );
  await exec(`insert into public.user_plans values('${id(306)}','zero')`);
  await denied(take(306), "groq_requests_used");
  // Fifty requests at the same moment never pass the number.
  await exec("update public.plans set max_groq_requests=20 where slug='starter'");
  const burst = await Promise.allSettled(
    Array.from({ length: 50 }, () => (parallelTake ? parallelTake(307) : exec(take(307)))),
  );
  assert.equal(burst.filter((r) => r.status === "fulfilled").length, 20);
  checks++;
  await expect(`select used from public.groq_request_usage where user_id='${id(307)}'`, 20);
  // Who may call what: learners only their own take and status.
  await expect(
    `select not has_function_privilege('authenticated','public.quota_plan_slug(uuid)','EXECUTE') and not has_function_privilege('authenticated','public.groq_request_status_for(uuid)','EXECUTE') and has_function_privilege('authenticated','public.groq_request_status()','EXECUTE') and not has_function_privilege('anon','public.groq_request_status()','EXECUTE') and has_function_privilege('authenticated','public.groq_request_take()','EXECUTE') and not has_function_privilege('authenticated','public.free_talk_budget(uuid)','EXECUTE')`,
  );
  for (const role of ["anon", "authenticated"]) {
    await exec("set role " + role);
    await denied(status(301), "permission denied");
    await denied(plan(301), "permission denied");
    await denied("select * from public.groq_request_usage", "permission denied");
    await exec("reset role");
  }
  // Emith speed limit and the learner's own voice time (20261130090000_emith_rate_limit_own_budget.sql).
  const speed = await readFile(
    new URL(
      "../supabase/migrations/20261130090000_emith_rate_limit_own_budget.sql",
      import.meta.url,
    ),
    "utf8",
  );
  await db.exec(speed);
  await db.exec(speed);
  checks++;
  await exec("update public.plans set max_groq_requests=1000 where slug='starter'");
  for (let n = 400; n <= 404; n++) await exec(`insert into auth.users values('${id(n)}',now())`);
  const used = (u) =>
    `select coalesce((select used from public.groq_request_usage where user_id='${id(u)}'),0)`;
  const logged = (u) =>
    `select count(*)::int from public.groq_request_log where user_id='${id(u)}'`;
  const slowWait = async (u) => {
    try {
      await exec(take(u));
    } catch (e) {
      assert.match(e.message, /groq_requests_slow_down/);
      checks++;
      return Number(e.detail);
    }
    throw new Error("expected groq_requests_slow_down");
  };
  // 15 in a minute pass; the 16th waits and is not counted against the month.
  for (let i = 1; i <= 15; i++) await expect(take(400), String(i));
  const wait = await slowWait(400);
  assert.ok(wait >= 1 && wait <= 60, `minute wait ${wait}`);
  checks++;
  await expect(used(400), 15);
  await expect(logged(400), 15);
  // Once a minute has passed, it goes ahead again.
  await exec(
    `update public.groq_request_log set at=at-interval '61 seconds' where user_id='${id(400)}'`,
  );
  await expect(take(400), "16");
  // 250 in an hour: the 251st waits even when the last minute was quiet.
  await exec(
    `insert into public.groq_request_log select '${id(401)}', now()-interval '30 minutes'+g*interval '1 second' from generate_series(1,249) g`,
  );
  await expect(take(401), "1");
  const hourWait = await slowWait(401);
  assert.ok(hourWait > 60 && hourWait <= 3600, `hour wait ${hourWait}`);
  checks++;
  // Requests older than an hour no longer count, and are cleared.
  await exec(
    `update public.groq_request_log set at=at-interval '2 hours' where user_id='${id(401)}'`,
  );
  await expect(take(401), "2");
  await expect(logged(401), 1);
  // Admins: no speed limit, nothing logged.
  for (let i = 0; i < 40; i++) await expect(take(300, "unlimited"), "true");
  await expect(logged(300), 0);
  // Forty requests at the same moment: exactly fifteen pass.
  const rush = await Promise.allSettled(
    Array.from({ length: 40 }, () => (parallelTake ? parallelTake(402) : exec(take(402)))),
  );
  assert.equal(rush.filter((r) => r.status === "fulfilled").length, 15);
  checks++;
  await expect(used(402), 15);
  // The month's number still wins when it is lower.
  await exec("update public.plans set max_groq_requests=3 where slug='starter'");
  for (let i = 1; i <= 3; i++) await expect(take(403), String(i));
  await denied(take(403), "groq_requests_used");
  await expect(logged(403), 3);
  // Several requests at once: «ترجم الصفحة» is 10 (20261130190000_emith_request_amounts.sql).
  const amounts = await readFile(
    new URL("../supabase/migrations/20261130190000_emith_request_amounts.sql", import.meta.url),
    "utf8",
  );
  await db.exec(amounts);
  await db.exec(amounts);
  checks++;
  await exec("update public.plans set max_groq_requests=1000 where slug='starter'");
  for (let n = 410; n <= 413; n++) await exec(`insert into auth.users values('${id(n)}',now())`);
  const many = (u, n, field = "used") =>
    `select public.groq_request_take_for('${id(u)}', ${n})->>'${field}'`;
  await expect(many(410, 10), "10");
  await expect(used(410), 10);
  await expect(logged(410), 10);
  // Ten more would make 20 in a minute: refused whole, nothing counted, with a wait.
  try {
    await exec(many(410, 10));
    throw new Error("expected groq_requests_slow_down");
  } catch (e) {
    assert.match(e.message, /groq_requests_slow_down/);
    assert.ok(Number(e.detail) >= 1 && Number(e.detail) <= 60, `wait ${e.detail}`);
    checks++;
  }
  await expect(used(410), 10);
  await expect(logged(410), 10);
  // Single requests still count one, and fit beside them.
  for (let i = 11; i <= 15; i++) await expect(take(410), String(i));
  await denied(take(410), "groq_requests_slow_down");
  // The month's number: ten more do not fit in 12, so none is taken; one still does.
  await exec("update public.plans set max_groq_requests=12 where slug='starter'");
  await expect(many(411, 10), "10");
  await exec(
    `update public.groq_request_log set at=at-interval '61 seconds' where user_id='${id(411)}'`,
  );
  await denied(many(411, 10), "groq_requests_used");
  await expect(used(411), 10);
  await expect(logged(411), 10);
  await expect(take(411), "11");
  // Amounts from 1 to 20 only.
  await denied(many(412, 0), "groq_requests_bad_amount");
  await denied(many(412, 21), "groq_requests_bad_amount");
  await expect(used(412), 0);
  // Admins: unlimited, nothing logged.
  await expect(many(300, 10, "unlimited"), "true");
  await expect(logged(300), 0);
  // Who may call what.
  await expect(
    `select has_function_privilege('authenticated','public.groq_request_take_many(integer)','EXECUTE') and not has_function_privilege('anon','public.groq_request_take_many(integer)','EXECUTE') and not has_function_privilege('authenticated','public.groq_request_take_for(uuid, integer)','EXECUTE') and not has_function_privilege('authenticated','public.groq_request_take_for(uuid)','EXECUTE')`,
  );
  await exec("update public.plans set max_groq_requests=1000 where slug='starter'");
  // Top-ups and boards in calls (20261204100000_emith_topups_board_requests.sql).
  await exec(
    "insert into public.plans(slug,price_cents,max_groq_requests) values('uzyra',2300,1000),('uzyra_plus',3000,1500),('uzyra_pro',4000,2000),('uzyra_max',5000,3000),('books_reader',1700,10000) on conflict (slug) do nothing",
  );
  const topups = await readFile(
    new URL(
      "../supabase/migrations/20261204100000_emith_topups_board_requests.sql",
      import.meta.url,
    ),
    "utf8",
  );
  await db.exec(topups);
  await db.exec(topups);
  checks++;
  await expect("select max_groq_requests from public.plans where slug='uzyra'", 500);
  await expect("select max_groq_requests from public.plans where slug='uzyra_plus'", 750);
  await expect("select max_groq_requests from public.plans where slug='uzyra_pro'", 1000);
  await expect("select max_groq_requests from public.plans where slug='uzyra_max'", 1500);
  await expect("select max_groq_requests from public.plans where slug='books_reader'", 10000);
  await expect("select max_groq_requests from public.plans where slug='starter'", 1000);
  await expect("select requests from public.emith_packs where slug='emith_250'", 250);
  await expect("select price_cents from public.emith_packs where slug='emith_250'", 300);
  for (let n = 420; n <= 423; n++) await exec(`insert into auth.users values('${id(n)}',now())`);
  const emithStatus = (u, field) =>
    `select public.groq_request_status_for('${id(u)}')->>'${field}'`;
  const emithStatusAll = (u) => `select public.groq_request_status_for('${id(u)}') as c`;
  const packGrant = (u, tx, env = "live", field = "bought") =>
    `select public.emith_pack_grant('${id(u)}','emith_250','${tx}','${env}')->>'${field}'`;
  // A sandbox payment is recorded but adds nothing; a live one adds 250, once per payment.
  await expect(packGrant(420, "txn_sandbox_1", "sandbox"), "0");
  await expect(packGrant(420, "txn_live_1"), "250");
  await expect(packGrant(420, "txn_live_1", "live", "granted"), "false");
  await expect(emithStatus(420, "bought"), "250");
  await denied(
    `select public.emith_pack_grant('${id(420)}','nope','txn_x_1','live')`,
    "emith_pack_unknown",
  );
  await denied(
    `select public.emith_pack_grant('${id(420)}','emith_250','txn_x_2','test')`,
    "emith_pack_bad_environment",
  );
  // The month's own first, then bought ones: 3 a month and 5 asked is 3 + 2 bought.
  await exec("update public.plans set max_groq_requests=3 where slug='starter'");
  await expect(many(420, 5), "3");
  await expect(emithStatus(420, "left"), "0");
  await expect(emithStatus(420, "bought"), "248");
  await expect(take(420, "bought"), "247");
  // Bought credits and their usage survive both old purchase dates and monthly resets.
  await exec(
    `update public.emith_pack_purchases set created_at='2000-01-01' where user_id='${id(420)}'`,
  );
  await exec(`update public.groq_request_usage set period='2000-01' where user_id='${id(420)}'`);
  await expect(emithStatus(420, "left"), "3");
  await expect(emithStatus(420, "bought"), "247");
  // Nothing bought: the month's end is the end, and the status says none are bought.
  for (let i = 1; i <= 3; i++) await expect(take(421), String(i));
  await denied(take(421), "groq_requests_used");
  await expect(emithStatus(421, "bought"), "0");
  // Too few bought for all of it: none is taken.
  await expect(packGrant(422, "txn_live_2"), "250");
  await exec(`insert into public.emith_bought_usage values('${id(422)}',249,now())`);
  for (let i = 1; i <= 3; i++) await expect(take(422), String(i));
  await denied(many(422, 2), "groq_requests_used");
  await expect(emithStatus(422, "bought"), "1");
  // A board in a call: 5 each, once per board, never refused, no speed limit.
  await exec(`insert into public.rita_v3_sessions values('${id(430)}','${id(423)}')`);
  await exec(
    `insert into public.free_talk_sessions(id,user_id,period_key,reserved_seconds,deadline,room_name) values('${id(430)}','${id(423)}','x',60,clock_timestamp()+interval '10 minutes','uzq-${"a".repeat(32)}')`,
  );
  const boardTake = (s, ref, field) =>
    `select public.emith_board_take('${id(s)}','${ref}',5)->>'${field}'`;
  await expect(boardTake(430, "board-ref-1", "taken"), "3");
  await expect(boardTake(430, "board-ref-1", "repeated"), "true");
  await expect(boardTake(430, "board-ref-1", "taken"), "3");
  await expect(emithStatus(423, "left"), "0");
  await expect(boardTake(430, "board-ref-1", "boardsOff"), "true");
  await expect(boardTake(430, "board-ref-2", "taken"), "0");
  await expect(packGrant(423, "txn_live_3"), "250");
  await expect(boardTake(430, "board-ref-3", "taken"), "5");
  await expect(boardTake(430, "board-ref-3", "bought"), "245");
  await expect(boardTake(430, "board-ref-3", "boardsOff"), "false");
  for (let i = 0; i < 20; i++) await expect(boardTake(430, `board-ref-burst-${i}`, "taken"), "5");
  await expect(emithStatus(423, "bought"), "145");
  await expect(logged(423), 0);
  await denied(
    `select public.emith_board_take('${id(431)}','board-ref-x',5)`,
    "emith_board_no_session",
  );
  await denied(`select public.emith_board_take('${id(430)}','short',5)`, "emith_board_bad_ref");
  await exec(`insert into public.rita_v3_sessions values('${id(432)}','${id(300)}')`);
  await exec(
    `insert into public.free_talk_sessions(id,user_id,period_key,reserved_seconds,deadline,room_name) values('${id(432)}','${id(300)}','x',60,clock_timestamp()+interval '10 minutes','uzq-${"b".repeat(32)}')`,
  );
  await expect(boardTake(432, "board-ref-admin", "unlimited"), "true");
  // Top-ups in any amount (20261210150000_emith_top_up_any_amount.sql): steps of 250 in one payment.
  const anyAmount = await readFile(
    new URL("../supabase/migrations/20261210150000_emith_top_up_any_amount.sql", import.meta.url),
    "utf8",
  );
  await db.exec(anyAmount);
  await db.exec(anyAmount);
  checks++;
  await expect("select max_quantity from public.emith_packs where slug='emith_250'", 20);
  await exec(`insert into auth.users values('${id(424)}',now())`);
  const packSteps = (u, tx, steps, field = "bought") =>
    `select public.emith_pack_grant('${id(u)}','emith_250','${tx}','live',${steps})->>'${field}'`;
  // Four steps in one payment: 1,000 requests, once per payment.
  await expect(packSteps(424, "txn_steps_1", 4), "1000");
  await expect(packSteps(424, "txn_steps_1", 4, "granted"), "false");
  await expect(
    `select quantity from public.emith_pack_purchases where transaction_id='txn_steps_1'`,
    4,
  );
  // Buying again adds on top; a call without a quantity is one step.
  await expect(
    `select public.emith_pack_grant('${id(424)}','emith_250','txn_steps_2','live')->>'bought'`,
    "1250",
  );
  await expect(packSteps(424, "txn_steps_3", 20), "6250");
  await denied(packSteps(424, "txn_steps_4", 21), "emith_pack_bad_quantity");
  await denied(packSteps(424, "txn_steps_5", 0), "emith_pack_bad_quantity");
  await expect(emithStatus(424, "bought"), "6250");
  // Four cheaper packs (20261224110000_emith_top_up_packs.sql): one pack a purchase, 2,000 at most.
  await exec(
    "alter table public.emith_packs add column if not exists dodo_product_test text, add column if not exists dodo_product_live text",
  );
  await exec("update public.emith_packs set dodo_product_test='pdt_old' where slug='emith_250'");
  const packs = await readFile(
    new URL("../supabase/migrations/20261224110000_emith_top_up_packs.sql", import.meta.url),
    "utf8",
  );
  await db.exec(packs);
  await db.exec(packs);
  checks++;
  await expect(
    "select string_agg(requests || ':' || price_cents || ':' || max_quantity, ' ' order by sort) from public.emith_packs where active",
    "250:200:1 500:300:1 1000:500:1 2000:800:1",
  );
  // The old pack is off sale with its price and Dodo product as they were; the new ones have none.
  await expect(
    "select active || ':' || price_cents || ':' || dodo_product_test from public.emith_packs where slug='emith_250'",
    "false:300:pdt_old",
  );
  await expect(
    "select count(*)::int from public.emith_packs where active and (dodo_product_test is not null or dodo_product_live is not null)",
    0,
  );
  // What was bought before stays; a payment already on its way for the old pack still counts.
  await expect(emithStatus(424, "bought"), "6250");
  await expect(packSteps(424, "txn_old_late", 4), "7250");
  await expect(packSteps(424, "txn_old_late", 4, "granted"), "false");
  const newPack = (u, size, tx, quantity = 1, field = "bought", env = "live") =>
    `select public.emith_pack_grant('${id(u)}','emith_pack_${size}','${tx}','${env}',${quantity})->>'${field}'`;
  await exec(`insert into auth.users values('${id(425)}',now())`);
  // Each pack adds exactly its requests, once per payment.
  await expect(newPack(425, 250, "txn_p_250"), "250");
  await expect(newPack(425, 500, "txn_p_500"), "750");
  await expect(newPack(425, 1000, "txn_p_1000"), "1750");
  await expect(newPack(425, 2000, "txn_p_2000"), "3750");
  await expect(newPack(425, 2000, "txn_p_2000", 1, "granted"), "false");
  await expect(emithStatus(425, "bought"), "3750");
  // The limit is one purchase's, not the learner's: the next one adds as much again.
  await expect(newPack(425, 2000, "txn_p_2000_b"), "5750");
  await expect(newPack(425, 2000, "txn_p_2000_c"), "7750");
  await denied(newPack(425, 2000, "txn_p_two", 2), "emith_pack_bad_quantity");
  await denied(newPack(425, 250, "txn_p_nine", 9), "emith_pack_bad_quantity");
  await expect(newPack(425, 2000, "txn_p_test", 1, "bought", "sandbox"), "7750");
  // Nothing over 2,000 in one purchase can be put on sale.
  await denied(
    "update public.emith_packs set max_quantity=2 where slug='emith_pack_2000'",
    "emith_packs_one_purchase_check",
  );
  await denied(
    "update public.emith_packs set active=true where slug='emith_250'",
    "emith_packs_one_purchase_check",
  );
  // A price the owner changes later is not put back by running the file again.
  await exec("update public.emith_packs set price_cents=900 where slug='emith_pack_2000'");
  await db.exec(packs);
  await expect("select price_cents from public.emith_packs where slug='emith_pack_2000'", 900);
  await exec("update public.emith_packs set price_cents=800 where slug='emith_pack_2000'");
  // Who may call what: all of it is the server's.
  await expect(
    `select not has_function_privilege('authenticated','public.emith_board_take(uuid, text, integer)','EXECUTE') and not has_function_privilege('authenticated','public.emith_pack_grant(uuid, text, text, text, integer)','EXECUTE') and not has_function_privilege('anon','public.emith_pack_grant(uuid, text, text, text, integer)','EXECUTE') and not has_function_privilege('authenticated','public.emith_bought_left(uuid)','EXECUTE') and not has_table_privilege('authenticated','public.emith_pack_purchases','SELECT') and not has_table_privilege('anon','public.emith_packs','SELECT')`,
  );
  await exec("update public.plans set max_groq_requests=1000 where slug='starter'");
  // Voice time with the learner's own sign-in: the same numbers as the server's reading.
  await exec(
    "create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$",
  );
  await exec("grant usage on schema auth to authenticated, anon");
  await exec("grant execute on function auth.uid() to authenticated, anon");
  await exec(`set request.jwt.claim.sub = '${id(404)}'`);
  await expect(
    `select public.free_talk_budget_mine() - 'serverNow' = public.free_talk_budget('${id(404)}') - 'serverNow'`,
  );
  await exec(`set request.jwt.claim.sub = '${id(300)}'`);
  await expect("select public.free_talk_budget_mine()->>'unlimited'", "true");
  await exec("set request.jwt.claim.sub = ''");
  await denied("select public.free_talk_budget_mine()", "free_talk_signed_out");
  // Who may call what.
  await expect(
    `select has_function_privilege('authenticated','public.free_talk_budget_mine()','EXECUTE') and not has_function_privilege('anon','public.free_talk_budget_mine()','EXECUTE') and not has_function_privilege('authenticated','public.groq_request_take_for(uuid)','EXECUTE') and not has_table_privilege('authenticated','public.groq_request_log','SELECT')`,
  );
  await exec("set role authenticated");
  await exec(`set request.jwt.claim.sub = '${id(404)}'`);
  await expect("select public.free_talk_budget_mine() ? 'limitSeconds'");
  await denied("select * from public.groq_request_log", "permission denied");
  await exec("reset role");
  // Emith requests by real tokens (20261219140000_emith_token_metering.sql): one request is
  // $0.001 of the model's real cost, kept in thousandths.
  await exec(
    `insert into public.groq_request_usage(user_id,period,used) values('${id(424)}',to_char(clock_timestamp() at time zone 'Asia/Amman','YYYY-MM'),7) on conflict (user_id,period) do update set used=7`,
  );
  const metering = await readFile(
    new URL("../supabase/migrations/20261219140000_emith_token_metering.sql", import.meta.url),
    "utf8",
  );
  await db.exec(metering);
  await db.exec(metering);
  checks++;
  // What was counted before is kept, in thousandths.
  await expect(emithStatus(424, "usedMilli"), "7000");
  await expect(emithStatus(424, "used"), "7.0");
  for (let n = 440; n <= 446; n++) await exec(`insert into auth.users values('${id(n)}',now())`);
  await exec("update public.plans set max_groq_requests=500 where slug='starter'");
  const hold = (u, tool) => `select public.emith_hold_for('${id(u)}','${tool}')`;
  const holdId = async (u, tool) => (await exec(`${hold(u, tool)}->>'id' as c`)).rows[0].c;
  const settle = (call, u, i, c, o, r, ok = true, field = "charged") =>
    `select public.emith_settle('${call}','${id(u)}',${i},${c},${o},${r},1,${ok})->>'${field}'`;
  const milli = (u) =>
    `select coalesce((select used_milli from public.groq_request_usage where user_id='${id(u)}'),0)::int`;
  // A page's translation keeps 2 aside, then costs its real tokens: 520 in, 430 out is 0.477.
  let call = await holdId(440, "page_translate");
  await expect(milli(440), 2000);
  await expect(used(440), 2);
  await expect(settle(call, 440, 520, 0, 430, 121), "477");
  await expect(milli(440), 477);
  await expect(used(440), 1);
  await expect(emithStatus(440, "left"), "499.5");
  // Settled once only.
  await expect(settle(call, 440, 520, 0, 430, 121, true, "repeated"), "true");
  await expect(milli(440), 477);
  // A failed answer costs nothing; a dearer one takes the rest from what is left.
  call = await holdId(440, "coach");
  await expect(settle(call, 440, 400, 0, 200, 100, false), "0");
  await expect(milli(440), 477);
  call = await holdId(440, "coach");
  await expect(settle(call, 440, 500, 256, 5000, 4000), "3675");
  await expect(milli(440), 4152);
  // The tokens and the real cost are kept per answer.
  await expect(`select cost_usd::text from public.emith_calls where id='${call}'`, "0.00367404");
  // Nothing left: refused; a little left: that is kept aside and the rest is written down unpaid.
  await exec("update public.plans set max_groq_requests=0 where slug='starter'");
  await denied(hold(441, "coach"), "groq_requests_used");
  await exec("update public.plans set max_groq_requests=1 where slug='starter'");
  await exec(
    `insert into public.groq_request_usage(user_id,period,used,used_milli) values('${id(442)}',to_char(clock_timestamp() at time zone 'Asia/Amman','YYYY-MM'),1,800)`,
  );
  call = await holdId(442, "coach");
  await expect(`select held_milli from public.emith_calls where id='${call}'`, 200);
  await expect(settle(call, 442, 520, 0, 430, 0), "200");
  await expect(`select unpaid_milli from public.emith_calls where id='${call}'`, 277);
  await expect(milli(442), 1000);
  await denied(hold(442, "coach"), "groq_requests_used");
  // Bought requests when the month's are gone, and back to bought ones first.
  await expect(packSteps(443, "txn_meter_1", 1), "250");
  await exec("update public.plans set max_groq_requests=0 where slug='starter'");
  call = await holdId(443, "cards");
  await expect(settle(call, 443, 800, 0, 200, 0), "406");
  await expect(emithStatus(443, "bought"), "249.5");
  await expect(emithStatus(443, "boughtMilli"), "249594");
  // A board in a call by its own tokens: 100 tokens is 0.071, once per board.
  await exec("update public.plans set max_groq_requests=500 where slug='starter'");
  await exec(`insert into public.rita_v3_sessions values('${id(433)}','${id(444)}')`);
  await exec(
    `insert into public.free_talk_sessions(id,user_id,period_key,reserved_seconds,deadline,room_name) values('${id(433)}','${id(444)}','x',60,clock_timestamp()+interval '10 minutes','uzq-${"c".repeat(32)}')`,
  );
  const boardCharge = (ref, tokens, field) =>
    `select public.emith_board_charge('${id(433)}','${ref}',${tokens})->>'${field}'`;
  await expect(boardCharge("board-ref-meter-1", 100, "takenMilli"), "71");
  await expect(boardCharge("board-ref-meter-1", 100, "repeated"), "true");
  await expect(milli(444), 71);
  // The older whole-request calls still work on the same counters.
  await expect(boardTake(433, "board-ref-meter-2", "taken"), "5");
  await expect(milli(444), 5071);
  await expect(many(444, 2, "taken"), "2");
  await expect(milli(444), 7071);
  // Admins: never held back, their answers are logged with their cost and charged nothing.
  call = await holdId(300, "page_translate");
  await expect(settle(call, 300, 520, 0, 1614, 1313), "0");
  await expect(
    `select cost_usd > 0 and charged_milli = 0 from public.emith_calls where id='${call}'`,
  );
  // The speed limit counts calls: 15 a minute.
  for (let i = 0; i < 15; i++) await holdId(445, "coach");
  await denied(hold(445, "coach"), "groq_requests_slow_down");
  // Who may call what: a learner keeps aside for themselves only; giving back and charging by
  // tokens is the server's; admins read the answers and change the prices.
  await expect(
    `select has_function_privilege('authenticated','public.emith_hold(text)','EXECUTE') and not has_function_privilege('anon','public.emith_hold(text)','EXECUTE') and not has_function_privilege('authenticated','public.emith_hold_for(uuid, text)','EXECUTE') and not has_function_privilege('authenticated','public.emith_settle(uuid, uuid, integer, integer, integer, integer, integer, boolean)','EXECUTE') and not has_function_privilege('authenticated','public.emith_board_charge(uuid, text, integer)','EXECUTE') and not has_function_privilege('authenticated','public.emith_add_month(uuid, text, bigint)','EXECUTE') and not has_table_privilege('authenticated','public.emith_meter','SELECT')`,
  );
  await exec(`set request.jwt.claim.sub = '${id(446)}'`);
  await expect("select public.emith_hold('coach')->>'held'", "1000");
  // The fixture's has_role reads user_roles as the caller (Supabase's runs as its owner).
  await exec("grant select on public.user_roles to authenticated");
  await exec("set role authenticated");
  await expect("select count(*)::int from public.emith_calls", 0);
  await denied("select public.emith_meter_set(0,0,0,1,null)", "emith_admin_only");
  await denied("select public.emith_usage_summary(null)", "emith_admin_only");
  await exec(`set request.jwt.claim.sub = '${id(300)}'`);
  await expect("select count(*)::int > 0 from public.emith_calls");
  await expect(
    "select jsonb_array_length(public.emith_usage_summary(now() - interval '1 day')) > 0",
  );
  await expect(
    "select public.emith_meter_set(0.33,0.17,0.71,0.001,null)->>'requestUsd'",
    "0.001000",
  );
  await exec("reset role");
  await exec("revoke select on public.user_roles from authenticated");
  await exec("set request.jwt.claim.sub = ''");

  // An admin's test of 500 requests (20261224100000_emith_admin_test.sql): the same holds, prices
  // and refusals as a learner's; the switch is for admins only, and only for their own account.
  const adminTest = await readFile(
    new URL("../supabase/migrations/20261224100000_emith_admin_test.sql", import.meta.url),
    "utf8",
  );
  const learnerBefore = (await exec(emithStatusAll(440))).rows[0].c;
  await db.exec(adminTest);
  await db.exec(adminTest);
  checks++;
  // Nothing moved for a learner: the same status, word for word, before and after the file.
  assert.deepEqual((await exec(emithStatusAll(440))).rows[0].c, learnerBefore);
  checks++;
  for (const n of [447, 448, 449]) await exec(`insert into auth.users values('${id(n)}',now())`);
  await exec(`insert into public.user_roles values('${id(449)}','admin')`);
  await exec("grant select on public.user_roles to authenticated");
  /** Press the switch as this person, with their own sign-in. */
  const press = async (u, on) => {
    await exec(`set request.jwt.claim.sub = '${u ? id(u) : ""}'`);
    await exec("set role authenticated");
    try {
      return (await exec(`select public.emith_admin_test_set(${on}) as c`)).rows[0].c;
    } finally {
      await exec("reset role");
      await exec("set request.jwt.claim.sub = ''");
    }
  };
  const testRows = "select count(*)::int from public.emith_admin_tests";
  // A learner who calls the switch is refused, nothing is written, and nothing of theirs moves.
  for (const [who, on, code] of [
    [447, true, "emith_admin_only"],
    [447, false, "emith_admin_only"],
    [0, true, "groq_requests_signed_out"],
  ]) {
    await assert.rejects(press(who, on), (e) => e.message.includes(code));
    checks++;
  }
  await expect(testRows, 0);
  await expect(emithStatus(447, "left"), "500.0");
  // Even a row written for a learner counts for nothing: the role is read again every time.
  await exec(`insert into public.emith_admin_tests values('${id(447)}',true,1)`);
  await expect(`select public.emith_test_period('${id(447)}') is null`);
  await expect(emithStatus(447, "plan"), "starter");
  await exec(`delete from public.emith_admin_tests where user_id='${id(447)}'`);
  // An admin has no limit until they press; then a full 500, for them alone.
  await expect(emithStatus(300, "unlimited"), "true");
  let on = await press(300, true);
  assert.deepEqual(
    [on.unlimited, on.plan, on.limit, Number(on.left), on.period, on.test.answers, on.test.last],
    [false, "admin", 500, 500, "test-1", 0, null],
  );
  checks++;
  await expect(emithStatus(449, "unlimited"), "true"); // another admin is not touched
  await expect(emithStatus(447, "left"), "500.0"); // nor a learner
  // The same answers take the same from the admin and from a learner, to the thousandth.
  const sum = (u, period) =>
    `select coalesce((select used_milli from public.groq_request_usage where user_id='${id(u)}' and period=${period}),0)::int`;
  const month = "to_char(clock_timestamp() at time zone 'Asia/Amman','YYYY-MM')";
  const usual = [
    ["page_translate", 520, 0, 430, 121, true, 477],
    ["coach", 500, 256, 5000, 4000, true, 3675],
    ["coach", 400, 0, 200, 100, false, 0],
    ["book_text", 800, 0, 200, 0, true, 406],
  ];
  let total = 0;
  for (const [tool, i, c, o, r, ok, takes] of usual) {
    total += takes;
    for (const u of [447, 300]) {
      call = await holdId(u, tool);
      await expect(settle(call, u, i, c, o, r, ok), String(takes));
      await expect(sum(u, u === 300 ? "'test-1'" : month), total);
    }
  }
  await expect(emithStatus(300, "left"), "495.4");
  await expect(emithStatus(447, "left"), "495.4");
  await expect(sum(300, month), 0); // the admin's month is never written
  // What the last request took and cost, and the test so far; a learner's status has no such part.
  const report = (await exec(`select public.groq_request_status_for('${id(300)}')->'test' as c`))
    .rows[0].c;
  assert.equal(report.answers, 3);
  assert.deepEqual(
    [report.last.tool, report.last.delivered, report.last.takenMilli, Number(report.last.costUsd)],
    ["book_text", true, 406, 0.000406],
  );
  assert.ok(
    Math.abs(Number(report.costUsd) - (0.0004769 + 0.00367404 + 0.000274 + 0.000406)) < 1e-9,
  );
  checks += 3;
  await expect(`select public.groq_request_status_for('${id(447)}') ? 'test'`, false);
  // A failed answer is said as it is: nothing taken.
  call = await holdId(300, "cards");
  await expect(settle(call, 300, 400, 0, 200, 0, false), "0");
  await expect(
    `select public.groq_request_status_for('${id(300)}')#>>'{test,last,delivered}'`,
    "false",
  );
  // A board in a call takes from the 500 by its own tokens, once.
  await exec(`insert into public.rita_v3_sessions values('${id(434)}','${id(300)}')`);
  await exec(
    `insert into public.free_talk_sessions(id,user_id,period_key,reserved_seconds,deadline,room_name) values('${id(434)}','${id(300)}','y',60,clock_timestamp()+interval '10 minutes','uzq-${"9".repeat(32)}')`,
  );
  const adminBoard = (ref, field) =>
    `select public.emith_board_charge('${id(434)}','${ref}',100)->>'${field}'`;
  await expect(adminBoard("board-ref-test-1", "takenMilli"), "71");
  await expect(adminBoard("board-ref-test-1", "repeated"), "true");
  await expect(sum(300, "'test-1'"), total + 71);
  // While an answer is being written the counter holds what is set aside; the panel (which reads
  // the rows with the admin's own sign-in) shows the finished answers only, before and after.
  const { finishedTestStatus } = await import("../src/lib/groq-requests.server.ts");
  /** The site's status as this person reads it: the database's, then finishedTestStatus. */
  const panel = async (u) => {
    const status = (await exec(emithStatusAll(u))).rows[0].c;
    const where = [];
    const query = {
      select: () => query,
      order: () => query,
      eq: (column, value) => (where.push(`${column} = '${value}'`), query),
      range: async (from, to) => {
        const of = `from public.emith_calls where ${where.join(" and ")}`;
        await exec(`set request.jwt.claim.sub = '${id(u)}'`);
        await exec("set role authenticated");
        try {
          const count = (await exec(`select count(*)::int as c ${of}`)).rows[0].c;
          const { rows } = await exec(
            `select to_jsonb(c) as c from (select id, tool, status, charged_milli, cost_usd, settled_at ${of} order by created_at, id offset ${from} limit ${to - from + 1}) c`,
          );
          return { data: rows.map((row) => row.c), count, error: null };
        } finally {
          await exec("reset role");
          await exec("set request.jwt.claim.sub = ''");
        }
      },
    };
    return finishedTestStatus({ from: () => query }, id(u), status);
  };
  const settledStatus = (await exec(emithStatusAll(300))).rows[0].c;
  const shown = await panel(300);
  // Nothing under way: the same numbers as the database's own counter and report.
  assert.deepEqual(
    [shown.usedMilli, shown.leftMilli, Number(shown.used), Number(shown.left)],
    [
      settledStatus.usedMilli,
      settledStatus.leftMilli,
      Number(settledStatus.used),
      Number(settledStatus.left),
    ],
  );
  assert.deepEqual(
    [shown.test.answers, shown.test.costUsd, shown.test.last.tool, shown.test.last.takenMilli],
    [
      settledStatus.test.answers,
      Number(settledStatus.test.costUsd),
      settledStatus.test.last.tool,
      settledStatus.test.last.takenMilli,
    ],
  );
  call = await holdId(300, "whiteboard");
  await expect(emithStatus(300, "usedMilli"), String(total + 71 + 1000)); // still set aside
  assert.deepEqual(await panel(300), shown); // and not shown
  await expect(settle(call, 300, 400, 0, 200, 0, false), "0");
  assert.equal((await panel(300)).usedMilli, total + 71);
  checks += 4;
  // The older whole-request take counts too, and call time stays without a limit.
  await expect(many(300, 2, "taken"), "2");
  await expect(sum(300, "'test-1'"), total + 2071);
  await expect(`select public.free_talk_budget('${id(300)}')->>'unlimited'`, "true");
  // Pressing 500 twice does not start again; back to no limit, and 500 again is a fresh 500.
  on = await press(300, true);
  assert.deepEqual([on.period, on.usedMilli], ["test-1", total + 2071]);
  checks++;
  // An answer still on its way when the test is left is charged to that test, not to the next.
  const late = await holdId(300, "coach");
  assert.equal((await press(300, false)).unlimited, true);
  checks++;
  await expect(emithStatus(300, "unlimited"), "true");
  call = await holdId(300, "coach");
  await expect(settle(call, 300, 500, 256, 5000, 4000), "0");
  on = await press(300, true);
  assert.deepEqual([on.period, on.usedMilli, on.test.last], ["test-2", 0, null]);
  checks++;
  await expect(settle(late, 300, 500, 256, 5000, 4000), "3675");
  await expect(sum(300, "'test-1'"), total + 2071 + 3675);
  await expect(sum(300, "'test-2'"), 0);
  // At 0 the admin is refused as a learner is, bought requests are left alone, and the switch
  // still answers.
  await exec(`select public.emith_pack_grant('${id(300)}','emith_250','txn_admin_1','live')`);
  await exec(`select public.emith_add_month('${id(300)}','test-2',499800)`);
  call = await holdId(300, "coach");
  await expect(`select held_milli from public.emith_calls where id='${call}'`, 200);
  await expect(settle(call, 300, 520, 0, 430, 0), "200");
  await expect(emithStatus(300, "left"), "0.0");
  await denied(hold(300, "coach"), "groq_requests_used");
  await denied(many(300, 2), "groq_requests_used");
  await expect(adminBoard("board-ref-test-2", "boardsOff"), "true");
  await expect(`select public.emith_bought_left('${id(300)}')`, 250);
  assert.equal((await press(300, false)).unlimited, true);
  checks++;
  await holdId(300, "coach");
  // The speed limit is a learner's too, in the test only.
  await exec(`delete from public.groq_request_log where user_id='${id(300)}'`);
  await press(300, true);
  for (let i = 0; i < 15; i++) await holdId(300, "coach");
  await denied(hold(300, "coach"), "groq_requests_slow_down");
  // An admin who stops being one is back on their own plan and month at once.
  await press(449, true);
  await exec(`delete from public.user_roles where user_id='${id(449)}'`);
  await expect(emithStatus(449, "plan"), "starter");
  await expect(emithStatus(449, "left"), "500.0");
  await assert.rejects(press(449, true), (e) => e.message.includes("emith_admin_only"));
  checks++;
  // The admin page: tests are not counted as charged to learners.
  await exec(`set request.jwt.claim.sub = '${id(300)}'`);
  await expect(
    `select (select sum((t->>'charged_milli')::bigint) from jsonb_array_elements(public.emith_usage_summary(null)) t) = (select sum(charged_milli) from public.emith_calls where period not like 'test-%')`,
  );
  await exec("set request.jwt.claim.sub = ''");
  // Who may call what: a signed-in person has the switch (admins only, above) and nothing else.
  await expect(
    `select has_function_privilege('authenticated','public.emith_admin_test_set(boolean)','EXECUTE') and not has_function_privilege('anon','public.emith_admin_test_set(boolean)','EXECUTE') and not has_function_privilege('authenticated','public.emith_test_period(uuid)','EXECUTE') and not has_function_privilege('authenticated','public.emith_test_report(uuid, text)','EXECUTE') and not has_function_privilege('authenticated','public.emith_hold_for(uuid, text)','EXECUTE') and not has_function_privilege('authenticated','public.groq_request_status_for(uuid)','EXECUTE') and not has_table_privilege('authenticated','public.emith_admin_tests','SELECT') and not has_table_privilege('authenticated','public.emith_admin_tests','UPDATE') and not has_table_privilege('anon','public.emith_admin_tests','SELECT')`,
  );
  await exec("revoke select on public.user_roles from authenticated");

  // Call time top-ups: extra hours on top of a plan with calls, used after the plan's own time.
  const callTime = await readFile(
    new URL("../supabase/migrations/20261219210000_call_time_top_up.sql", import.meta.url),
    "utf8",
  );
  await db.exec(callTime);
  await db.exec(callTime);
  checks++;
  await exec(
    "insert into public.plans(slug,price_cents,free_talk_seconds,free_talk_period) values('talk_day',2300,600,'daily'),('books_reader',1700,0,'daily'),('lite_3m',2500,0,'daily') on conflict(slug) do update set price_cents=excluded.price_cents,free_talk_seconds=excluded.free_talk_seconds,free_talk_period=excluded.free_talk_period",
  );
  for (const [n, slug] of [
    [601, "talk_day"],
    [602, "books_reader"],
    [603, null],
    [604, "lite_3m"],
  ]) {
    await exec("insert into auth.users values($1,now())", [id(n)]);
    if (slug) {
      await exec(
        `insert into public.user_plans values('${id(n)}','${slug}') on conflict(user_id) do update set plan_slug=excluded.plan_slug`,
      );
      await exec(
        `insert into public.subscriptions(user_id,plan_slug,status,current_period_end,environment) values('${id(n)}','${slug}','active',now()+interval '20 days','live')`,
      );
    }
  }
  const canBuy = (n) => `select public.call_time_can_buy('${id(n)}')`;
  await expect(canBuy(601), true);
  await expect(canBuy(602), false); // Books Reader has no calls
  await expect(canBuy(603), false); // the free plan
  await expect(canBuy(604), false); // a plan without voice
  await expect(canBuy(1), true); // admin
  const grant = (n, tx, env, qty, field) =>
    `select public.call_time_grant('${id(n)}','call_hour','${tx}','${env}',${qty})->>'${field}'`;
  await expect(grant(601, "call-tx-1", "live", 2, "seconds"), "7200");
  await expect(grant(601, "call-tx-1", "live", 2, "granted"), "false"); // once per payment
  await expect(grant(601, "call-tx-2", "sandbox", 1, "bought"), "7200"); // test payments add nothing
  await denied(grant(601, "call-tx-3", "live", 21, "seconds"), "call_time_bad_quantity");
  await denied(
    `select public.call_time_grant('${id(601)}','nope_pack','call-tx-4','live',1)`,
    "call_time_unknown",
  );
  const budget = (n, field) => `select public.free_talk_budget('${id(n)}')->>'${field}'`;
  await expect(budget(601, "limitSeconds"), "600");
  await expect(budget(601, "availableSeconds"), "7800");
  await expect(budget(601, "boughtSeconds"), "7200");
  // A call holds up to an hour of the plan's time and the bought time together.
  for (let n = 651; n <= 660; n++)
    await exec("insert into public.rita_v3_sessions values($1,$2)", [id(n), id(601)]);
  await expect(
    `select (public.free_talk_reserve('${id(601)}','${id(651)}')->>'reservedSeconds')::int`,
    3600,
  );
  // While the call is open, its whole reservation shows as used; bought usage is not written yet.
  await expect(budget(601, "boughtSeconds"), "4200");
  await expect(`select count(*)::int from public.call_time_bought_usage`, 0);
  // It ends after 1,000 seconds: 600 from the plan, 400 from bought time.
  await exec(
    `update public.free_talk_sessions set active_at=created_at,charged_seconds=1000,state='closed',closed_at=clock_timestamp() where id='${id(651)}'`,
  );
  await expect(
    `select seconds::int from public.call_time_bought_usage where user_id='${id(601)}'`,
    400,
  );
  await expect(budget(601, "availableSeconds"), "6800");
  await expect(budget(601, "boughtSeconds"), "6800");
  // A whiteboard clip takes from bought time too, by its length.
  await expect(
    `select public.voice_board_charge('${id(601)}',2500,'call-time-clip-1')->>'charged'`,
    "true",
  );
  await expect(
    `select seconds::int from public.call_time_bought_usage where user_id='${id(601)}'`,
    403,
  );
  await expect(budget(601, "boughtSeconds"), "6797");
  // Another day's calls past that day's allowance: kept per day, never more than was bought.
  await exec(
    `insert into public.free_talk_sessions(id,user_id,period_key,reserved_seconds,charged_seconds,created_at,deadline,state,room_name) values('${id(652)}','${id(601)}','2000-01-01',3600,3600,now()-interval '2 hours',now()-interval '1 hour','reserved','uzq-${"d".repeat(32)}')`,
  );
  await exec(`update public.free_talk_sessions set state='closed' where id='${id(652)}'`);
  await expect(
    `select seconds::int from public.call_time_bought_usage where user_id='${id(601)}' and period_key='2000-01-01'`,
    3000,
  );
  await expect(budget(601, "boughtSeconds"), "3797");
  await expect(budget(601, "availableSeconds"), "3797");
  await exec(
    `insert into public.free_talk_sessions(id,user_id,period_key,reserved_seconds,charged_seconds,created_at,deadline,state,room_name) values('${id(653)}','${id(601)}','2000-01-02',3600,3600,now()-interval '2 hours',now()-interval '1 hour','reserved','uzq-${"e".repeat(32)}'),('${id(654)}','${id(601)}','2000-01-02',3600,3600,now()-interval '4 hours',now()-interval '3 hours','reserved','uzq-${"f".repeat(32)}')`,
  );
  await exec(
    `update public.free_talk_sessions set state='closed' where id in ('${id(653)}','${id(654)}')`,
  );
  await expect(
    `select sum(seconds)::int from public.call_time_bought_usage where user_id='${id(601)}'`,
    7200,
  );
  await expect(budget(601, "boughtSeconds"), "0");
  await expect(budget(601, "availableSeconds"), "0");
  await denied(`select public.free_talk_reserve('${id(601)}','${id(655)}')`, "free_talk_exhausted");
  // More time bought: usable at once.
  await expect(grant(601, "call-tx-5", "live", 1, "bought"), "3600");
  await expect(budget(601, "availableSeconds"), "3600");
  // Bought time waits while the learner is on a plan without calls, and comes back with one.
  await exec(`update public.user_plans set plan_slug='books_reader' where user_id='${id(601)}'`);
  await exec(`update public.subscriptions set plan_slug='books_reader' where user_id='${id(601)}'`);
  await expect(budget(601, "availableSeconds"), "0");
  await expect(budget(601, "boughtSeconds"), "3600");
  await expect(budget(601, "boughtUsable"), "false");
  await exec(`update public.user_plans set plan_slug='talk_day' where user_id='${id(601)}'`);
  await exec(`update public.subscriptions set plan_slug='talk_day' where user_id='${id(601)}'`);
  await expect(budget(601, "availableSeconds"), "3600");
  // Learners without calls: a purchase that reached them anyway adds no call time.
  await expect(grant(602, "call-tx-6", "live", 1, "seconds"), "3600");
  await expect(budget(602, "availableSeconds"), "0");
  // Who may call what: the learner reads only their own status; the rest is the server's.
  await expect(
    `select has_function_privilege('authenticated','public.call_time_top_up_mine()','EXECUTE') and not has_function_privilege('anon','public.call_time_top_up_mine()','EXECUTE') and not has_function_privilege('authenticated','public.call_time_grant(uuid, text, text, text, integer)','EXECUTE') and not has_function_privilege('authenticated','public.call_time_can_buy(uuid)','EXECUTE') and not has_function_privilege('authenticated','public.call_time_record_use(uuid, text)','EXECUTE') and not has_table_privilege('authenticated','public.call_time_purchases','SELECT') and not has_table_privilege('authenticated','public.call_time_bought_usage','INSERT') and not has_table_privilege('authenticated','public.call_time_packs','SELECT')`,
  );
  await exec(`set request.jwt.claim.sub = '${id(601)}'`);
  await exec("set role authenticated");
  await expect("select public.call_time_top_up_mine()->>'canBuy'", "true");
  await expect("select public.call_time_top_up_mine()->>'boughtSeconds'", "3600");
  await exec(`set request.jwt.claim.sub = '${id(604)}'`);
  await expect("select public.call_time_top_up_mine()->>'canBuy'", "false");
  await exec("reset role");
  await exec("set request.jwt.claim.sub = ''");
  // A free start for every account (20261228010000_free_start_for_everyone.sql): 10 minutes of
  // calls and 15 Emith requests, once, and the services open without a plan.
  await exec(
    `create type public.app_role as enum ('admin','user');
     create function public.has_role(uuid, public.app_role) returns boolean language sql as $$ select public.has_role($1, $2::text) $$;
     create table public.toolkit_claims(user_id uuid, offer_id uuid, expires_at timestamptz);
     alter table public.plans add column updated_at timestamptz, add column rita_voice_minutes_monthly int,
       add column max_flashcards int, add column max_todo_tasks int, add column max_calendar_items int,
       add column max_groups int, add column max_ai_questions int, add column max_summaries int,
       add column max_all_in_one_lectures int, add column max_all_in_one_questions int,
       add column max_archive_questions int, add column todo_full boolean, add column rich_cards boolean,
       add column feature_ai_import boolean, add column feature_all_in_one boolean,
       add column feature_archive_qgen boolean, add column feature_lecture_qgen boolean,
       add column feature_review boolean, add column feature_whiteboard boolean;`,
  );
  // The rule it replaces, as it is live: the free plan has nothing and opens nothing.
  const lockedRule = await readFile(
    new URL("../supabase/migrations/20261218190000_services_subscribers_only.sql", import.meta.url),
    "utf8",
  );
  await db.exec(
    lockedRule.slice(0, lockedRule.indexOf("-- 3) Lesson and book content")) + "commit;",
  );
  for (let n = 801; n <= 809; n++)
    await exec(`insert into auth.users values('${id(n)}',${n === 802 ? "null" : "now()"})`);
  for (let n = 851; n <= 899; n++)
    await exec("insert into public.rita_v3_sessions values($1,$2)", [
      id(n),
      id(n < 870 ? 801 : n < 880 ? 804 : n < 890 ? 805 : 806),
    ]);
  const open = (n) => `select public.service_access('${id(n)}')`;
  await expect(open(801), false);
  await expect(emithStatus(801, "limit"), "0");
  await expect(budget(801, "limitSeconds"), "0");
  // What must not move: a paid learner's and an admin's own status, word for word.
  const paidStatus = `select (public.groq_request_status_for('${id(601)}') - 'resetsAt') || (public.free_talk_budget('${id(601)}') - 'serverNow') || (public.groq_request_status_for('${id(300)}') - 'resetsAt') as c`;
  const paidBefore = (await exec(paidStatus)).rows[0].c;
  const freeStart = await readFile(
    new URL("../supabase/migrations/20261228010000_free_start_for_everyone.sql", import.meta.url),
    "utf8",
  );
  await db.exec(freeStart);
  await db.exec(freeStart);
  checks++;
  assert.deepEqual((await exec(paidStatus)).rows[0].c, paidBefore);
  checks++;
  await expect(
    "select count(*)::int from public.plans where emith_period='lifetime' or services_open",
    1,
  );

  // A brand new account: everything opens, 10 minutes and 15 requests, nothing that comes back.
  await expect(open(801), true);
  await exec(`set request.jwt.claim.sub = '${id(801)}'`);
  await exec("set role authenticated");
  await expect("select public.my_service_access()", true);
  await exec("reset role");
  await exec("set request.jwt.claim.sub = ''");
  await expect(emithStatus(801, "left"), "15.0");
  await expect(emithStatus(801, "limit"), "15");
  await expect(emithStatus(801, "period"), "lifetime");
  await expect(`select public.groq_request_status_for('${id(801)}')->'resetsAt' = 'null'::jsonb`);
  await expect(budget(801, "limitSeconds"), "600");
  await expect(budget(801, "availableSeconds"), "600");
  await expect(budget(801, "period"), "lifetime");
  await expect(`select public.free_talk_budget('${id(801)}')->'resetsAt' = 'null'::jsonb`);
  await expect(canBuy(801), false); // extra hours stay for plans with calls
  // Calls need a confirmed email, as before; reading and lessons do not wait for it.
  await denied(budget(802, "availableSeconds"), "free_talk_email_unverified");
  await expect(open(802), true);

  // First call: 4 minutes. Second call: only the 6 minutes left are given, and the voice server
  // ends it at that moment.
  const call801 = async (n) =>
    (await exec(`select public.free_talk_reserve('${id(801)}','${id(n)}') as c`)).rows[0].c;
  const openCall = async (n) => {
    await exec(`select public.free_talk_claim('${id(n)}')`);
    await exec(`select public.free_talk_bind('${id(n)}','worker-${n}')`);
  };
  /** Move an open call's start back, as if it had been going on for that long. */
  const goneBy = (n, seconds) =>
    exec(
      `update public.free_talk_sessions set created_at=created_at-interval '${seconds} seconds',deadline=deadline-interval '${seconds} seconds' where id='${id(n)}'`,
    );
  let lease = await call801(851);
  assert.equal(lease.reservedSeconds, 600);
  checks++;
  await openCall(851);
  await goneBy(851, 239);
  await exec(`select public.free_talk_settle('${id(851)}')`);
  await expect(
    `select charged_seconds between 239 and 242 from public.free_talk_sessions where id='${id(851)}'`,
  );
  await exec(`update public.free_talk_sessions set charged_seconds=240 where id='${id(851)}'`);
  await expect(budget(801, "availableSeconds"), "360");
  // The minutes end in the middle of the second call: it is counted to its end and nothing starts again.
  lease = await call801(852);
  assert.equal(lease.reservedSeconds, 360);
  assert.equal(lease.availableSeconds, 360);
  checks += 2;
  await openCall(852);
  await goneBy(852, 361);
  await denied(`select public.free_talk_reserve('${id(801)}','${id(853)}')`, "free_talk_exhausted");
  await exec(`select public.free_talk_settle('${id(852)}')`);
  await expect(`select charged_seconds from public.free_talk_sessions where id='${id(852)}'`, 360);
  await expect(budget(801, "availableSeconds"), "0");
  await expect(budget(801, "limitSeconds"), "600");
  await denied(`select public.free_talk_reserve('${id(801)}','${id(853)}')`, "free_talk_exhausted");
  await expect(
    `select public.voice_board_charge('${id(801)}',1000,'free-start-clip-1')->>'reason'`,
    "exhausted",
  );
  // Not tomorrow, not next month: the same key at any time.
  await exec(
    `update public.free_talk_sessions set created_at=created_at-interval '40 days',deadline=deadline-interval '40 days',closed_at=closed_at-interval '40 days' where user_id='${id(801)}'`,
  );
  await expect(budget(801, "availableSeconds"), "0");
  // Without minutes everything else goes on: the services stay open, the requests are untouched.
  await expect(open(801), true);
  await expect(emithStatus(801, "left"), "15.0");

  // Requests: counted by what an answer cost, down to nothing, then refused with the reason.
  call = await holdId(801, "coach");
  await expect(settle(call, 801, 520, 0, 430, 100, true), "477");
  await expect(emithStatus(801, "left"), "14.5");
  call = await holdId(801, "coach");
  await expect(settle(call, 801, 400, 0, 200, 100, false), "0"); // a failed answer takes nothing
  await expect(emithStatus(801, "left"), "14.5");
  // A lecture keeps 5 aside while it is written, and takes no more than what is left.
  call = await holdId(801, "lecture");
  await expect(emithStatus(801, "left"), "9.5");
  await expect(settle(call, 801, 30000, 0, 9000, 0, true), "14523");
  await expect(emithStatus(801, "left"), "0.0");
  await expect(emithStatus(801, "used"), "15.0");
  await denied(`select public.emith_hold_for('${id(801)}','coach')`, "groq_requests_used");
  await denied(`select public.groq_request_take_for('${id(801)}',1)`, "groq_requests_used");
  await exec(`do $$ declare d text; begin
    begin perform public.emith_hold_for('${id(801)}','coach');
    exception when others then get stacked diagnostics d = pg_exception_detail; end;
    if d is distinct from 'lifetime' then raise exception 'wrong detail: %', d; end if; end $$`);
  checks++;
  // It is not the month's counter, so no new month brings them back.
  await expect(
    `select count(*)::int from public.groq_request_usage where user_id='${id(801)}' and period<>'lifetime'`,
    0,
  );
  await expect(open(801), true); // books and lessons still open at zero

  // Fifteen at once on one account: never more than 15.
  const atOnce = await Promise.allSettled(
    Array.from({ length: 15 }, () => exec(`select public.emith_hold_for('${id(803)}','lecture')`)),
  );
  assert.equal(atOnce.filter((r) => r.status === "fulfilled").length, 3);
  checks++;
  await expect(emithStatus(803, "left"), "0.0");

  // An account from before: the older free 10 minutes, used then, are the same once.
  await exec(
    `insert into public.free_talk_sessions(id,user_id,period_key,reserved_seconds,charged_seconds,created_at,deadline,state,room_name) values('${id(870)}','${id(804)}','lifetime',600,500,now()-interval '30 days',now()-interval '30 days'+interval '10 minutes','closed','uzq-${"1".repeat(32)}')`,
  );
  await exec(
    `insert into public.groq_request_usage(user_id,period,used,used_milli) values('${id(804)}','2000-02',30,30000)`,
  );
  await expect(budget(804, "availableSeconds"), "100");
  await expect(emithStatus(804, "left"), "15.0");

  // Buying a plan without calls keeps the free minutes that are left, until they are used.
  const paysFor = async (n, slug) => {
    await exec(
      `insert into public.user_plans values('${id(n)}','${slug}') on conflict(user_id) do update set plan_slug=excluded.plan_slug`,
    );
    await exec(`delete from public.subscriptions where user_id='${id(n)}'`);
    await exec(
      `insert into public.subscriptions(user_id,plan_slug,status,current_period_end,environment) values('${id(n)}','${slug}','active',now()+interval '20 days','live')`,
    );
  };
  await paysFor(805, "lite_3m");
  await expect(budget(805, "plan"), "lite_3m");
  await expect(budget(805, "availableSeconds"), "600");
  await expect(emithStatus(805, "period") + ` ~ '^\\d{4}-\\d{2}$'`);
  await exec(`select public.free_talk_reserve('${id(805)}','${id(880)}')`);
  await openCall(880);
  await expect(budget(805, "limitSeconds"), "600"); // the call that is open is still on them
  await goneBy(880, 601);
  await exec(`select public.free_talk_settle('${id(880)}')`);
  await expect(budget(805, "limitSeconds"), "0"); // used: the plan's own rule, no calls
  await denied(`select public.free_talk_reserve('${id(805)}','${id(881)}')`, "free_talk_exhausted");
  // A plan with calls has its own minutes, whole, whatever was used of the free ones.
  await paysFor(801, "talk_day");
  await expect(budget(801, "availableSeconds"), "600");
  await expect(budget(801, "period") + ` ~ '^\\d{4}-\\d{2}-\\d{2}$'`);
  // Back on the free plan: the free start is not given a second time.
  await exec(`delete from public.user_plans where user_id='${id(801)}'`);
  await expect(budget(801, "availableSeconds"), "0");
  await expect(emithStatus(801, "left"), "0.0");

  // «For now»: the free plan's own row changes or ends it.
  await exec(
    "update public.plans set free_talk_seconds=300,max_groq_requests=5 where slug='starter'",
  );
  await expect(budget(806, "availableSeconds"), "300");
  await expect(emithStatus(806, "left"), "5.0");
  await exec("update public.plans set services_open=false where slug='starter'");
  await expect(open(806), false);
  await expect(open(601), true);
  await exec(
    `insert into public.toolkit_claims values('${id(806)}','${id(1)}',now()+interval '1 day')`,
  );
  await expect(open(806), true); // a running offer, as before
  await expect(
    `select not has_function_privilege('authenticated','public.service_access(uuid)','EXECUTE') and not has_function_privilege('authenticated','public.emith_plan_period(text, timestamptz)','EXECUTE') and not has_function_privilege('authenticated','public.free_talk_once_used(uuid)','EXECUTE') and not has_function_privilege('authenticated','public.free_talk_budget(uuid)','EXECUTE') and not has_function_privilege('authenticated','public.emith_hold_for(uuid, text)','EXECUTE') and has_function_privilege('authenticated','public.emith_hold(text)','EXECUTE') and has_function_privilege('authenticated','public.my_service_access()','EXECUTE')`,
  );
  console.log(
    `PASS: ${checks} database quota checks (${isolatedUrl ? "PostgreSQL with independent concurrent connections" : "isolated PGlite; parallel requests serialized by runtime"}).`,
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await db.close();
}

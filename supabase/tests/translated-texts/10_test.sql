-- Saved translations: a text is given to one request at a time, kept once, counted, and stopped at
-- the owner's limit. Users 1 and 2 are learners, 9 is an admin.
create or replace function pg_temp.is(got anyelement, want anyelement, what text) returns void
language plpgsql as $$
begin
  if got is distinct from want then raise exception '%: got %, want %', what, got, want; end if;
end $$;
create or replace function pg_temp.refused(command text, what text) returns void
language plpgsql as $$
begin
  begin
    execute command;
  exception when others then
    return;
  end;
  raise exception '%: was allowed', what;
end $$;
create or replace function pg_temp.k(n integer) returns text language sql as $$
  select lpad(to_hex(n), 64, '0')
$$;
create or replace function pg_temp.take(who integer, translate boolean, variadic n integer[])
returns jsonb language sql as $$
  select public.translation_take('hi', (select array_agg(pg_temp.k(x)) from unnest(n) x),
    ('00000000-0000-4000-8000-00000000000' || who)::uuid, translate)
$$;

set role service_role;
-- Reading alone claims nothing.
select pg_temp.is(pg_temp.take(1, false, 1, 2), '{"texts": {}, "mine": [], "busy": []}'::jsonb, 'nothing yet');
select pg_temp.is(jsonb_array_length(pg_temp.take(1, true, 1, 2, 2, 3)->'mine'), 3, 'the first asks');
select pg_temp.is(pg_temp.take(2, true, 1, 2, 3, 4)->'mine', jsonb_build_array(pg_temp.k(4)),
  'a second learner gets only what nobody is translating');
select pg_temp.is(jsonb_array_length(pg_temp.take(2, false, 1, 2, 3, 9)->'busy'), 3,
  'and is told which ones are on their way');
-- Another language is another text.
select pg_temp.is(jsonb_array_length(public.translation_take('es-mx', array[pg_temp.k(1)],
  '00000000-0000-4000-8000-000000000001', true)->'mine'), 1, 'another language');

select public.translation_save('hi', jsonb_build_object(pg_temp.k(1), 'एक', pg_temp.k(2), 'दो'),
  array[pg_temp.k(3)], '{}', 1000000, 0, 1000000);
select pg_temp.is(pg_temp.take(2, false, 1, 2, 3)->'texts',
  jsonb_build_object(pg_temp.k(1), 'एक', pg_temp.k(2), 'दो'), 'everyone reads them');
select pg_temp.is((select usd from public.translation_spend), 1.04::numeric, 'the cost is counted');
select pg_temp.is((select texts from public.translation_spend), 2, 'two texts');
-- What is kept is not replaced, and a failed text can be asked for again at once, three times.
select public.translation_save('hi', jsonb_build_object(pg_temp.k(1), 'x'), '{}', '{}', 0, 0, 0);
select pg_temp.is(pg_temp.take(2, false, 1)->'texts'->>pg_temp.k(1), 'एक', 'kept as it was');
select pg_temp.is(jsonb_array_length(pg_temp.take(2, true, 3)->'mine'), 1, 'second try');
select public.translation_save('hi', '{}', array[pg_temp.k(3)], '{}', 0, 0, 0);
select pg_temp.is(jsonb_array_length(pg_temp.take(2, true, 3)->'mine'), 1, 'third try');
select public.translation_save('hi', '{}', array[pg_temp.k(3)], '{}', 0, 0, 0);
select pg_temp.is(pg_temp.take(2, true, 3) - 'texts', '{"mine": [], "busy": []}'::jsonb,
  'then it rests a day, and nobody waits for it');
update public.translated_texts set claimed_at = claimed_at - interval '25 hours';
select pg_temp.is(jsonb_array_length(pg_temp.take(2, true, 3)->'mine'), 1, 'and is tried again');
-- The model was down: that does not count as a try.
select pg_temp.is(jsonb_array_length(pg_temp.take(2, true, 7)->'mine'), 1, 'asked while it is down');
select public.translation_save('hi', '{}', '{}', array[pg_temp.k(7)], 0, 0, 0);
select pg_temp.is((select tries from public.translated_texts where key = pg_temp.k(7))::integer, 0, 'not a try');
select pg_temp.is(jsonb_array_length(pg_temp.take(2, true, 7)->'mine'), 1, 'asked again at once');
select public.translation_save('hi', '{}', '{}', array[pg_temp.k(7)], 0, 0, 0);
-- A request that never came back.
select pg_temp.is(jsonb_array_length(pg_temp.take(1, true, 5)->'mine'), 1, 'claimed');
select pg_temp.is(pg_temp.take(2, true, 5)->'mine', '[]'::jsonb, 'still being translated');
update public.translated_texts set claimed_at = claimed_at - interval '61 seconds'
 where key = pg_temp.k(5);
select pg_temp.is(jsonb_array_length(pg_temp.take(2, true, 5)->'mine'), 1, 'given again');
-- Throwing one away.
select pg_temp.is(public.translation_forget('hi', array[pg_temp.k(1)]), 1, 'forgotten');
select pg_temp.is(pg_temp.take(2, false, 1)->'texts', '{}'::jsonb, 'gone');
select pg_temp.refused($$select public.translation_take('hi', array['no'], null, true)$$, 'a bad key');
select pg_temp.refused($$select public.translation_take('../x', array[lpad('1', 64, '0')], null, true)$$, 'a bad language');
select pg_temp.refused($$select public.translation_take('hi', '{}', null, true)$$, 'no keys');

-- The account's own limit, then the day's.
update public.translation_settings set learner_daily_texts = 0;
select pg_temp.is(pg_temp.take(1, true, 2, 6),
  jsonb_build_object('texts', jsonb_build_object(pg_temp.k(2), 'दो'), 'mine', '[]'::jsonb,
    'busy', '[]'::jsonb, 'stopped', 'learner'), 'over the account''s limit: kept texts still come');
select pg_temp.is(jsonb_array_length(pg_temp.take(9, true, 6)->'mine'), 1, 'not for an admin');
update public.translation_settings set learner_daily_texts = 3000;

reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
select pg_temp.refused($$select * from public.translated_texts$$, 'a learner reads the table');
select pg_temp.refused($$insert into public.translated_texts (lang, key, body) values ('hi', lpad('7', 64, '0'), 'x')$$, 'a learner writes');
select pg_temp.refused($$select public.translation_take('hi', array[lpad('7', 64, '0')], null, true)$$, 'a learner takes');
select pg_temp.refused($$select public.translation_save('hi', '{}', '{}', '{}', 0, 0, 0)$$, 'a learner saves');
select pg_temp.refused($$select public.translation_forget('hi', array[lpad('2', 64, '0')])$$, 'a learner deletes');
select pg_temp.refused($$select public.translation_admin_read()$$, 'a learner reads the cost');
select pg_temp.refused($$select public.translation_admin_set(true, 100)$$, 'a learner sets the limit');
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000009';
select pg_temp.is(public.translation_admin_read()->>'todayUsd', '1.04000000', 'today''s cost');
select pg_temp.is(public.translation_admin_read()->'languages', '[{"code": "hi", "texts": 1}]'::jsonb, 'languages');
select pg_temp.is(public.translation_admin_set(true, 1)->>'dailyUsd', '1.00', 'the new limit');
select pg_temp.refused($$select public.translation_admin_set(true, -1)$$, 'less than nothing');
reset role;
set role service_role;
select pg_temp.is(pg_temp.take(2, true, 8)->>'stopped', 'day', 'the day''s money is spent');
reset role;
set role authenticated;
select public.translation_admin_set(false, 50);
reset role;
set role service_role;
select pg_temp.is(pg_temp.take(2, true, 8)->>'stopped', 'off', 'turned off');
reset role;
reset request.jwt.claim.sub;
set role anon;
select pg_temp.refused($$select public.translation_admin_read()$$, 'signed out');
select pg_temp.refused($$select * from public.translation_spend$$, 'signed out, the cost');
reset role;

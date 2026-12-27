-- Finished words stops: only the function saves them, only when every word was right, each learner
-- sees their own. User 1 and 2 subscribe, 3 does not, 4 is locked.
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

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
select pg_temp.is(public.complete_path_words('00000000-0000-4000-8000-0000000000a1', array['w-01','w-02']),
  '{"saved": false, "missing": 1}'::jsonb, 'a word still owed');
select pg_temp.is(public.complete_path_words('00000000-0000-4000-8000-0000000000a1', null),
  '{"saved": false, "missing": 3}'::jsonb, 'no words');
select pg_temp.is(public.complete_path_words('00000000-0000-4000-8000-0000000000a2', array['w-01']),
  '{"saved": false, "missing": 0}'::jsonb, 'a stop without words');
select pg_temp.is((select count(*) from public.rita_path_item_progress), 0::bigint, 'nothing saved yet');
select pg_temp.is(public.complete_path_words('00000000-0000-4000-8000-0000000000a1', array['w-03','w-01','w-02','x']),
  '{"saved": true}'::jsonb, 'every word right');
select pg_temp.is(public.complete_path_words('00000000-0000-4000-8000-0000000000a1', array['w-03','w-01','w-02']),
  '{"saved": true}'::jsonb, 'again');
select pg_temp.is((select count(*) from public.rita_path_item_progress), 1::bigint, 'saved once');
select pg_temp.refused($$select public.complete_path_words('00000000-0000-4000-8000-0000000000a3', array['w-01'])$$, 'a quiz stop');
select pg_temp.refused($$insert into public.rita_path_item_progress (user_id, item_id) values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a2')$$, 'writing a row directly');
select pg_temp.refused($$delete from public.rita_path_item_progress$$, 'deleting a row');

set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
select pg_temp.is((select count(*) from public.rita_path_item_progress), 0::bigint, 'another learner sees nothing');

set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000003';
select pg_temp.refused($$select public.complete_path_words('00000000-0000-4000-8000-0000000000a1', array['w-01','w-02','w-03'])$$, 'no subscription');
set request.jwt.claim.sub = '00000000-0000-4000-8000-000000000004';
select pg_temp.refused($$select public.complete_path_words('00000000-0000-4000-8000-0000000000a1', array['w-01','w-02','w-03'])$$, 'a locked account');
reset request.jwt.claim.sub;
set role anon;
select pg_temp.refused($$select public.complete_path_words('00000000-0000-4000-8000-0000000000a1', array['w-01','w-02','w-03'])$$, 'signed out');
select pg_temp.refused($$select * from public.rita_path_item_progress$$, 'reading signed out');
reset role;

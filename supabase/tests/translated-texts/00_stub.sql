-- As on the real project.
alter role service_role bypassrls;
-- The meter's price function, as 20261219140000_emith_token_metering.sql has it (gpt-oss-120b).
create or replace function public.emith_cost_usd(p_input bigint, p_cached bigint, p_output bigint)
returns numeric language sql stable as $$
  select (greatest(coalesce(p_input, 0) - coalesce(p_cached, 0), 0) * 0.33
        + coalesce(p_cached, 0) * 0.17 + coalesce(p_output, 0) * 0.71) / 1000000.0
$$;
insert into public.user_roles values ('00000000-0000-4000-8000-000000000009', 'admin');

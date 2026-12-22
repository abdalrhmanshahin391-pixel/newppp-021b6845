-- Dodo Payments in place of Paddle (Dec 19 2026). Same content as supabase/migrations/20261219200000_dodo_payments.sql. Paddle declined uzywa.com, so checkout and
-- subscriptions move to Dodo Payments (Merchant of Record). Safe to run more than once; nothing is
-- deleted. The old paddle_* columns stay as history and the site no longer reads the price ones.
-- * plans / emith_packs: the Dodo product of each plan or top-up, one per payment mode (Dodo's test
--   and live modes have different product ids). Filled by Admin > Plans > "Send plans to Dodo", or
--   pasted by hand there.
-- * subscriptions / customer_payment_methods: provider says whose ids a row holds. Rows written
--   before today are Paddle's ('paddle') and are ignored by the site; new rows are 'dodo'. For a
--   Dodo row, paddle_subscription_id holds Dodo's subscription id (sub_...) and paddle_customer_id
--   its customer id (cus_...); the column names are historical.

alter table public.plans
  add column if not exists dodo_product_test text,
  add column if not exists dodo_product_live text;

alter table public.emith_packs
  add column if not exists dodo_product_test text,
  add column if not exists dodo_product_live text;

alter table public.subscriptions
  add column if not exists provider text not null default 'paddle';
alter table public.customer_payment_methods
  add column if not exists provider text not null default 'paddle';

alter table public.subscriptions drop constraint if exists subscriptions_provider_check;
alter table public.subscriptions
  add constraint subscriptions_provider_check check (provider in ('paddle', 'dodo'));
alter table public.customer_payment_methods drop constraint if exists customer_payment_methods_provider_check;
alter table public.customer_payment_methods
  add constraint customer_payment_methods_provider_check check (provider in ('paddle', 'dodo'));

create index if not exists subscriptions_user_provider
  on public.subscriptions (user_id, provider, environment);


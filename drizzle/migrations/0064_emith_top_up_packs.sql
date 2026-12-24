-- Transaction boundaries are managed by the migration tool.
-- Cheaper Emith top-ups in four packs (Dec 24 2026, the owner's prices), in place of 250 for $3 a
-- step. A learner picks one pack and pays its price; one purchase adds 2,000 requests at most, and
-- they may buy again as often as they like (no limit on the total).
--   250 for $2, 500 for $3, 1,000 for $5, 2,000 for $8.
-- * Each pack is a new row with no Dodo product yet: Admin > Plans > "Send plans to Dodo" makes the
--   four products and saves their ids. Until then the checkout says the pack is not switched on and
--   charges nothing.
-- * The old pack (emith_250) stays, switched off, with its own Dodo product and its price: it is not
--   sold any more, and "Send plans to Dodo" leaves its product as it is. A payment already on its way
--   for it still adds what was paid for (emith_pack_grant reads switched-off packs too).
-- * Bought requests, purchases and their use are not touched.
-- * A pack on sale can never add more than 2,000 requests in one payment (a check on the table).
-- Needs 20261210150000_emith_top_up_any_amount.sql and 20261219200000_dodo_payments.sql.
-- Idempotent: safe to run more than once (a price changed later by hand is kept).

update public.emith_packs set active = false, updated_at = clock_timestamp()
where active
  and slug not in ('emith_pack_250', 'emith_pack_500', 'emith_pack_1000', 'emith_pack_2000');

insert into public.emith_packs
  (slug, name, requests, price_cents, currency, max_quantity, active, sort)
values
  ('emith_pack_250', 'Emith top-up', 250, 200, 'USD', 1, true, 11),
  ('emith_pack_500', 'Emith top-up', 500, 300, 'USD', 1, true, 12),
  ('emith_pack_1000', 'Emith top-up', 1000, 500, 'USD', 1, true, 13),
  ('emith_pack_2000', 'Emith top-up', 2000, 800, 'USD', 1, true, 14)
on conflict (slug) do nothing;

alter table public.emith_packs drop constraint if exists emith_packs_one_purchase_check;
alter table public.emith_packs
  add constraint emith_packs_one_purchase_check
  check (not active or requests * max_quantity <= 2000);

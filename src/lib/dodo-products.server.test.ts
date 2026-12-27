import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { emithProductOutOfStep, syncEmithPackToDodo } from "./dodo-products.server.ts";

const KEY = "DODO_PAYMENTS_API_KEY";
const PACK = {
  slug: "emith_pack_250",
  name: "Emith top-up",
  requests: 250,
  price_cents: 200,
  currency: "USD",
  active: true,
  dodo_product_test: null as string | null,
  dodo_product_live: null as string | null,
};

type Product = {
  product_id: string;
  name?: string;
  description?: string;
  price?: Record<string, unknown>;
  is_archived?: boolean;
};

/** A stand-in for Dodo's product API: keeps products, counts calls by method. */
function fakeDodo() {
  const products = new Map<string, Product>();
  const calls: string[] = [];
  const bodies: Omit<Product, "product_id">[] = [];
  const answer = async (input: unknown, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    calls.push(`${method} ${url.host}`);
    const id = decodeURIComponent(url.pathname.split("/")[2] ?? "");
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    if (body) bodies.push(body);
    if (method === "POST") {
      const product_id = `pdt_${products.size + 1}`;
      products.set(product_id, { product_id, ...body });
      return Response.json({ product_id });
    }
    const product = products.get(id);
    if (!product) return Response.json({ message: "not found" }, { status: 404 });
    if (method === "PATCH") Object.assign(product, body);
    if (method === "DELETE") product.is_archived = true;
    return method === "GET" ? Response.json(product) : new Response("");
  };
  return { products, calls, bodies, answer };
}

/** A stand-in for the one table: update().eq/or().select(), as the sync uses it. */
function fakeDb(row: typeof PACK, { broken = false, beforeSave = () => {} } = {}) {
  const saves: Record<string, unknown>[] = [];
  return {
    saves,
    from(table: string) {
      assert.equal(table, "emith_packs");
      return {
        update(values: Record<string, unknown>) {
          const tests: (() => boolean)[] = [];
          const query = {
            eq(column: keyof typeof PACK, value: unknown) {
              tests.push(() => row[column] === value);
              return query;
            },
            or(filter: string) {
              const column = filter.split(".")[0] as "dodo_product_test" | "dodo_product_live";
              assert.equal(filter, `${column}.is.null,${column}.eq.""`);
              tests.push(() => !row[column]);
              return query;
            },
            async select() {
              if (broken) return { data: null, error: { message: "no database" } };
              beforeSave();
              if (!tests.every((ok) => ok())) return { data: [], error: null };
              Object.assign(row, values);
              saves.push(values);
              return { data: [{ slug: row.slug }], error: null };
            },
          };
          return query;
        },
      };
    },
  };
}

const originalFetch = globalThis.fetch;
const originalKey = process.env[KEY];
let dodo = fakeDodo();
beforeEach(() => {
  dodo = fakeDodo();
  process.env[KEY] = "test-only-not-a-provider-credential";
  globalThis.fetch = dodo.answer as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env[KEY];
  else process.env[KEY] = originalKey;
});

test("a pack with no product gets one, at its price with the service fee, once", async () => {
  const row = { ...PACK };
  const db = fakeDb(row);
  const first = await syncEmithPackToDodo(db, row, "sandbox");
  assert.deepEqual(first.failed, []);
  assert.equal(row.dodo_product_test, "pdt_1");
  assert.equal(row.dodo_product_live, null);
  assert.deepEqual(dodo.bodies[0].price, {
    type: "one_time_price",
    price: 250,
    currency: "USD",
    discount: 0,
    purchasing_power_parity: false,
    tax_inclusive: false,
  });
  assert.match(dodo.bodies[0].description ?? "", /includes a \$0\.50 service fee/);
  await syncEmithPackToDodo(db, row, "sandbox");
  assert.equal(dodo.products.size, 1, "the second time makes nothing");
  assert.equal(dodo.calls.filter((c) => c.startsWith("PATCH")).length, 0);
  // Live mode has a product of its own.
  await syncEmithPackToDodo(db, row, "live");
  assert.equal(row.dodo_product_live, "pdt_2");
  assert.equal(row.dodo_product_test, "pdt_1");
  assert.ok(dodo.calls.includes("POST live.dodopayments.com"));
});

test("an older price is changed on the same product", async () => {
  const row = { ...PACK, dodo_product_test: "pdt_old" };
  dodo.products.set("pdt_old", {
    product_id: "pdt_old",
    name: "Emith top-up (250 requests)",
    price: { type: "one_time_price", price: 200, currency: "USD" },
  });
  assert.equal(emithProductOutOfStep(row, { amountCents: 200, currency: "USD" }), true);
  const sync = await syncEmithPackToDodo(fakeDb(row), row, "sandbox");
  assert.deepEqual(sync.failed, []);
  assert.equal(row.dodo_product_test, "pdt_old");
  assert.equal(dodo.products.size, 1);
  assert.equal(dodo.products.get("pdt_old")?.price?.price, 250);
});

test("two buyers at the same moment end with one product on sale", async () => {
  const row = { ...PACK };
  const db = fakeDb(row, { beforeSave: () => void (row.dodo_product_test ??= "pdt_first") });
  const sync = await syncEmithPackToDodo(db, { ...row }, "sandbox");
  assert.deepEqual(sync.failed, []);
  assert.equal(row.dodo_product_test, "pdt_first");
  assert.equal(db.saves.length, 0);
  assert.equal(dodo.products.get("pdt_1")?.is_archived, true, "the second one is put away");
});

test("a product that could not be saved is put away, not left behind", async () => {
  const row = { ...PACK };
  const sync = await syncEmithPackToDodo(fakeDb(row, { broken: true }), row, "sandbox");
  assert.equal(sync.failed.length, 1);
  assert.equal(row.dodo_product_test, null);
  assert.equal(dodo.products.get("pdt_1")?.is_archived, true);
});

test("a pack that is off, or has no price, is not sent", async () => {
  for (const row of [
    { ...PACK, active: false },
    { ...PACK, price_cents: 0 },
  ])
    await syncEmithPackToDodo(fakeDb(row), row, "sandbox");
  assert.deepEqual(dodo.calls, []);
});

test("in step only when Dodo's price is the site's price with the fee", () => {
  assert.equal(emithProductOutOfStep(PACK, null), true);
  assert.equal(emithProductOutOfStep(PACK, { amountCents: 250, currency: "USD" }), false);
  assert.equal(emithProductOutOfStep(PACK, { amountCents: 250, currency: "usd" }), false);
  assert.equal(emithProductOutOfStep(PACK, { amountCents: 250, currency: "EUR" }), true);
  assert.equal(emithProductOutOfStep(PACK, {}), true);
});

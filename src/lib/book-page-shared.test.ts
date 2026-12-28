import assert from "node:assert/strict";
import test from "node:test";
import { claimSharedPage, readSharedPage, sharedPageKey, type Shelf } from "./book-page-shared.ts";

/** The two database functions, as 20261228150000_translated_texts.sql writes them. */
function table() {
  const rows = new Map<string, { body: string | null; free: boolean }>();
  const calls: string[] = [];
  const rpc: Shelf["rpc"] = async (name, args) => {
    calls.push(name);
    if (name === "translation_take") {
      const [key] = args.p_keys as string[];
      const id = `${String(args.p_lang)} ${key}`;
      const row = rows.get(id);
      if (row?.body) return { data: { texts: { [key]: row.body }, mine: [] }, error: null };
      const mine = Boolean(args.p_translate) && (!row || row.free);
      if (mine) rows.set(id, { body: null, free: false });
      return {
        data: { texts: {}, mine: mine ? [key] : [], busy: mine ? [] : [key] },
        error: null,
      };
    }
    for (const [key, body] of Object.entries(args.p_texts as Record<string, string>))
      rows.set(`${String(args.p_lang)} ${key}`, { body, free: false });
    for (const key of args.p_failed as string[])
      rows.set(`${String(args.p_lang)} ${key}`, { body: null, free: true });
    assert.deepEqual([args.p_input, args.p_cached, args.p_output], [0, 0, 0]);
    return { data: null, error: null };
  };
  return { rpc, calls, rows };
}
const shelf = (rpc: Shelf["rpc"], more: Partial<Shelf> = {}): Shelf => ({
  rpc,
  lang: "hi",
  text: "Heidi lief schnell den Berg hinauf.",
  userId: "u1",
  sleep: async () => {},
  ...more,
});
const BLOCKS = [{ kind: "paragraph" as const, text: "हाइडी दौड़ी।" }];

test("the first reader's page is there for everyone after, in that language only", async () => {
  const { rpc } = table();
  assert.equal(await readSharedPage(shelf(rpc)), null);
  const first = await claimSharedPage(shelf(rpc));
  assert.ok("keep" in first);
  await first.keep(BLOCKS);
  assert.deepEqual(await readSharedPage(shelf(rpc)), BLOCKS);
  assert.equal(await readSharedPage(shelf(rpc, { lang: "ur" })), null);
  assert.equal(await readSharedPage(shelf(rpc, { text: "Another page." })), null);
});

test("the second of two readers waits for the first one's page", async () => {
  const { rpc } = table();
  const first = await claimSharedPage(shelf(rpc));
  assert.ok("keep" in first);
  let waits = 0;
  const second = await claimSharedPage(
    shelf(rpc, {
      sleep: async () => {
        if (++waits === 3) await first.keep(BLOCKS);
      },
    }),
  );
  assert.deepEqual(second, { blocks: BLOCKS });
  assert.equal(waits, 3);
});

test("when nothing comes the second translates for themselves; when the first failed, for all", async () => {
  const slow = table();
  await claimSharedPage(shelf(slow.rpc));
  const alone = await claimSharedPage(shelf(slow.rpc));
  assert.ok("keep" in alone);
  await alone.keep(BLOCKS);
  assert.equal(slow.calls.includes("translation_save"), false);

  const failed = table();
  const first = await claimSharedPage(shelf(failed.rpc));
  assert.ok("keep" in first);
  await first.keep(null);
  const next = await claimSharedPage(shelf(failed.rpc));
  assert.ok("keep" in next);
  await next.keep(BLOCKS);
  assert.deepEqual(await readSharedPage(shelf(failed.rpc)), BLOCKS);
});

test("without the tables, or with translating turned off, it is as before, with no wait", async () => {
  for (const rpc of [
    async () => ({ data: null, error: { message: "could not find the function" } }),
    async () => {
      throw new Error("no server key");
    },
    async () => ({ data: { texts: {}, mine: [], stopped: "off" }, error: null }),
  ] as Shelf["rpc"][]) {
    const place = await claimSharedPage(
      shelf(rpc, { sleep: () => assert.fail("nothing to wait for") }),
    );
    assert.equal(await readSharedPage(shelf(rpc)), null);
    assert.ok("keep" in place);
    await place.keep(BLOCKS);
  }
});

test("a page too long for the table is not kept", async () => {
  const { rpc } = table();
  const first = await claimSharedPage(shelf(rpc));
  assert.ok("keep" in first);
  await first.keep([{ kind: "paragraph", text: "अ".repeat(60_000) }]);
  assert.equal(await readSharedPage(shelf(rpc)), null);
  assert.match(await sharedPageKey("x"), /^[0-9a-f]{64}$/);
});

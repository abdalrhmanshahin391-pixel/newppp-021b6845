import assert from "node:assert/strict";
import test from "node:test";
import { createMirror, LAST_ACCOUNT, SEEN, type SyncTable } from "./cloud-sync-core.ts";

type Row = { user_id: string; key: string; value: unknown; updated_at: string };

/** An in-memory study_state table that answers the mirror's few query shapes. */
function fakeTable(initial: Row[]) {
  const rows = [...initial];
  const log: string[] = [];
  let clock = 100;
  const stamp = () => `t${(clock += 1)}`;
  const table = (): SyncTable => ({
    select(columns: string, options?: { count?: "exact"; head?: boolean }) {
      const filters: ((r: Row) => boolean)[] = [];
      const run = () => {
        const found = rows.filter((r) => filters.every((f) => f(r)));
        log.push(`select ${columns}${found.length ? ` (${found.length})` : ""}`);
        if (options?.head) return { data: null, error: null, count: found.length };
        const pick = columns.split(",");
        return {
          data: found.map((r) =>
            Object.fromEntries(pick.map((c) => [c, r[c as keyof Row]])),
          ) as never,
          error: null,
        };
      };
      const chain = {
        eq(column: string, value: string) {
          filters.push((r) => r[column as keyof Row] === value);
          return chain;
        },
        in(column: string, values: string[]) {
          filters.push((r) => values.includes(r[column as keyof Row] as string));
          return chain;
        },
        then(resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) {
          return Promise.resolve(run()).then(resolve, reject);
        },
      };
      return chain as never;
    },
    upsert(input: object[]) {
      const written = input.map((raw) => {
        const r = raw as Row;
        if (r.value === null) throw new Error("not-null");
        const at = stamp();
        const existing = rows.find((x) => x.user_id === r.user_id && x.key === r.key);
        if (existing) Object.assign(existing, { value: r.value, updated_at: at });
        else rows.push({ ...r, updated_at: at });
        return { key: r.key, updated_at: at };
      });
      log.push(`upsert ${written.map((w) => w.key).join(",")}`);
      return { select: () => Promise.resolve({ data: written, error: null }) };
    },
    delete() {
      return {
        eq: (_c: string, uid: string) => ({
          in: (_k: string, keys: string[]) => {
            log.push(`delete ${keys.join(",")}`);
            for (let i = rows.length - 1; i >= 0; i -= 1)
              if (rows[i].user_id === uid && keys.includes(rows[i].key)) rows.splice(i, 1);
            return Promise.resolve({ data: null, error: null });
          },
        }),
      };
    },
  });
  return { rows, log, table };
}

function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const row = (key: string, value: unknown, updated_at: string): Row => ({
  user_id: "u1",
  key,
  value,
  updated_at,
});

test("a new account on the device downloads its whole kit and remembers what it saw", async () => {
  const db = fakeTable([row("rita_decks", [1], "a"), row("rita_notes", { n: 1 }, "b")]);
  const storage = fakeStorage({ [LAST_ACCOUNT]: "someone-else", rita_decks: "[9]" });
  let changed = 0;
  const m = createMirror({ table: db.table, storage, changed: () => (changed += 1) });
  await m.adopt("u1");
  assert.equal(storage.getItem("rita_decks"), "[1]");
  assert.equal(storage.getItem("rita_notes"), '{"n":1}');
  assert.equal(storage.getItem(LAST_ACCOUNT), "u1");
  assert.deepEqual(JSON.parse(storage.getItem(SEEN)!), {
    uid: "u1",
    at: { rita_decks: "a", rita_notes: "b" },
  });
  assert.ok(changed >= 1);
});

test("the same account again fetches only the list, and nothing more when nothing changed", async () => {
  const db = fakeTable([row("rita_decks", [1], "a"), row("rita_notes", { n: 1 }, "b")]);
  const storage = fakeStorage({
    [LAST_ACCOUNT]: "u1",
    [SEEN]: JSON.stringify({ uid: "u1", at: { rita_decks: "a", rita_notes: "b" } }),
    rita_decks: "[1]",
    rita_notes: '{"n":1}',
  });
  let changed = 0;
  const m = createMirror({ table: db.table, storage, changed: () => (changed += 1) });
  await m.adopt("u1");
  assert.deepEqual(db.log, ["select key,updated_at (2)"]);
  assert.equal(storage.getItem("rita_decks"), "[1]");
  assert.equal(changed, 0);
});

test("the same account downloads just the changed value and never empties the device first", async () => {
  const db = fakeTable([row("rita_decks", [1, 2], "a2"), row("rita_notes", { n: 1 }, "b")]);
  const storage = fakeStorage({
    [LAST_ACCOUNT]: "u1",
    [SEEN]: JSON.stringify({ uid: "u1", at: { rita_decks: "a", rita_notes: "b" } }),
    rita_decks: "[1]",
    rita_notes: '{"n":1}',
  });
  const removed: string[] = [];
  const realRemove = storage.removeItem;
  storage.removeItem = (k: string) => (removed.push(k), realRemove(k));
  const m = createMirror({ table: db.table, storage, changed: () => {} });
  await m.adopt("u1");
  assert.deepEqual(db.log, ["select key,updated_at (2)", "select key,value,updated_at (1)"]);
  assert.equal(storage.getItem("rita_decks"), "[1,2]");
  assert.equal(storage.getItem("rita_notes"), '{"n":1}');
  assert.deepEqual(removed, []);
});

test("a value removed on another device leaves; one made here and never saved is saved", async () => {
  const db = fakeTable([row("rita_notes", { n: 1 }, "b")]);
  const storage = fakeStorage({
    [LAST_ACCOUNT]: "u1",
    [SEEN]: JSON.stringify({ uid: "u1", at: { rita_decks: "a", rita_notes: "b" } }),
    rita_decks: "[1]",
    rita_notes: '{"n":1}',
    rita_offline: '"made offline"',
  });
  const m = createMirror({ table: db.table, storage, changed: () => {} });
  await m.adopt("u1");
  assert.equal(storage.getItem("rita_decks"), null);
  assert.equal(db.rows.find((r) => r.key === "rita_offline")?.value, "made offline");
  const seen = JSON.parse(storage.getItem(SEEN)!).at;
  assert.ok(seen.rita_offline && !seen.rita_decks);
});

test("a removal is a delete, so it no longer sinks the other changes in the same save", async () => {
  const db = fakeTable([row("rita_decks", [1], "a"), row("rita_notes", { n: 1 }, "b")]);
  const storage = fakeStorage({ [LAST_ACCOUNT]: "u1" });
  const m = createMirror({ table: db.table, storage, changed: () => {} });
  await m.adopt("u1");
  storage.removeItem("rita_decks");
  assert.equal(m.track("rita_decks"), true);
  storage.setItem("rita_notes", '{"n":2}');
  m.track("rita_notes");
  await m.flush();
  assert.deepEqual(
    db.rows.map((r) => [r.key, r.value]),
    [["rita_notes", { n: 2 }]],
  );
  // What this device saved itself is not downloaded again next time.
  const seen = JSON.parse(storage.getItem(SEEN)!).at;
  assert.equal(seen.rita_notes, db.rows[0].updated_at);
  assert.equal("rita_decks" in seen, false);
});

test("asking twice while the first is still loading shares one download", async () => {
  const db = fakeTable([row("rita_decks", [1], "a")]);
  const storage = fakeStorage({ [LAST_ACCOUNT]: "u1" });
  const m = createMirror({ table: db.table, storage, changed: () => {} });
  await Promise.all([m.adopt("u1"), m.adopt("u1")]);
  assert.deepEqual(db.log, ["select key,value,updated_at (1)"]);
});

test("signing out wipes the kit and the record of what was seen", async () => {
  const db = fakeTable([row("rita_decks", [1], "a")]);
  const storage = fakeStorage({ [LAST_ACCOUNT]: "u1" });
  const m = createMirror({ table: db.table, storage, changed: () => {} });
  await m.adopt("u1");
  m.forget();
  assert.equal(storage.getItem("rita_decks"), null);
  assert.equal(storage.getItem(SEEN), null);
  assert.equal(storage.getItem(LAST_ACCOUNT), null);
  assert.equal(m.track("rita_decks"), false);
});

test("a brand-new account keeps what was made on the device before signing up", async () => {
  const db = fakeTable([]);
  const storage = fakeStorage({ rita_decks: "[5]", rita_study_muted: "1" });
  const m = createMirror({ table: db.table, storage, changed: () => {} });
  await m.adopt("u1");
  assert.equal(storage.getItem("rita_decks"), "[5]");
  assert.deepEqual(
    db.rows.map((r) => r.key),
    ["rita_decks"],
  );
});

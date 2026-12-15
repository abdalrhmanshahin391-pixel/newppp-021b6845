/**
 * The study-kit mirror behind `cloud-sync.ts`, written against small interfaces so it can be
 * tested without a browser or a database.
 *
 * Opening the site used to wipe the device's copy of the kit and download every saved value again,
 * on every page load, even for the account that was already on the device. Now the same account
 * asks only for the list of keys with their `updated_at`, downloads just the values that changed
 * since this device last saw them, and never empties the device copy first.
 */

export const PREFIX = "rita_";
const LOCAL_ONLY = new Set(["rita_study_muted", "rita_mem_muted", "rita_fc_creator_mode"]);
/** Which account this device last belonged to (deliberately not a `rita_` key: never mirrored). */
export const LAST_ACCOUNT = "rj_last_account";
/** The `updated_at` of each saved value this device holds, for the account in LAST_ACCOUNT. */
export const SEEN = "rj_sync_seen";
/** Values are fetched in groups, so a long key list never makes an over-long address. */
const FETCH_GROUP = 60;

export function synced(key: string) {
  return key.startsWith(PREFIX) && !LOCAL_ONLY.has(key);
}

type Row = { key: string; value?: unknown; updated_at?: string | null };
type Result<T> = { data: T | null; error: unknown };

/** The few query shapes the mirror uses (supabase-js's builder satisfies it). */
export type SyncTable = {
  select(columns: string, options?: { count?: "exact"; head?: boolean }): SyncFilter;
  upsert(
    rows: object[],
    options: { onConflict: string },
  ): { select(columns: string): PromiseLike<Result<Row[]>> };
  delete(): {
    eq(
      column: string,
      value: string,
    ): { in(column: string, values: string[]): PromiseLike<Result<unknown>> };
  };
};
export type SyncFilter = PromiseLike<Result<Row[]> & { count?: number | null }> & {
  eq(column: string, value: string): SyncFilter;
  in(column: string, values: string[]): SyncFilter;
};

export type SyncStorage = {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export type SyncDeps = {
  table: () => SyncTable;
  /** The storage's own (unpatched) methods; the mirror's writes must not count as the user's. */
  storage: SyncStorage;
  /** Tells the page that saved values changed under it. */
  changed: () => void;
  now?: () => string;
};

export function createMirror(deps: SyncDeps) {
  const { storage } = deps;
  const now = deps.now ?? (() => new Date().toISOString());
  let userId: string | null = null;
  const dirty = new Set<string>();
  /** The account adopted (or being adopted) in this page; asking again shares its result. */
  let adopting: { uid: string; done: Promise<void> } | null = null;

  const readSeen = (uid: string): Record<string, string> | null => {
    try {
      const raw = storage.getItem(SEEN);
      const parsed = raw
        ? (JSON.parse(raw) as { uid?: string; at?: Record<string, string> })
        : null;
      return parsed?.uid === uid && parsed.at ? parsed.at : null;
    } catch {
      return null;
    }
  };
  const writeSeen = (uid: string, at: Record<string, string>) => {
    try {
      storage.setItem(SEEN, JSON.stringify({ uid, at }));
    } catch {
      /* storage full: the next visit downloads everything, as before */
    }
  };

  const localKeys = () => {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k && synced(k)) keys.push(k);
    }
    return keys;
  };

  /** Writes one saved value onto the device; true when the device copy changed. */
  const apply = (key: string, value: unknown) => {
    const next = value === null || value === undefined ? null : JSON.stringify(value);
    const current = storage.getItem(key);
    if (next === current) return false;
    try {
      if (next === null) storage.removeItem(key);
      else storage.setItem(key, next);
      return true;
    } catch {
      // A full device (Safari keeps about 5 MB) skips this value instead of stopping the rest.
      return false;
    }
  };

  const remove = (key: string) => {
    if (storage.getItem(key) === null) return false;
    storage.removeItem(key);
    return true;
  };

  async function flush() {
    const uid = userId;
    if (!uid || dirty.size === 0) return;
    const keys = Array.from(dirty);
    dirty.clear();
    const rows: { user_id: string; key: string; value: unknown; updated_at: string }[] = [];
    const removed: string[] = [];
    for (const key of keys) {
      const raw = storage.getItem(key);
      if (raw === null) {
        removed.push(key);
        continue;
      }
      let value: unknown;
      try {
        value = JSON.parse(raw);
      } catch {
        value = raw;
      }
      // The column cannot hold an empty value; a removal is a delete instead (below). Sending a
      // null used to fail the whole batch, so every other change in it was lost too.
      if (value === null) continue;
      rows.push({ user_id: uid, key, value, updated_at: now() });
    }
    const seen = readSeen(uid) ?? {};
    let ok = true;
    try {
      if (rows.length) {
        const { data, error } = await deps
          .table()
          .upsert(rows, { onConflict: "user_id,key" })
          .select("key,updated_at");
        if (error) throw error;
        for (const row of data ?? []) if (row.updated_at) seen[row.key] = row.updated_at;
      }
      if (removed.length) {
        const { error } = await deps.table().delete().eq("user_id", uid).in("key", removed);
        if (error) throw error;
        for (const key of removed) delete seen[key];
      }
    } catch {
      ok = false;
    }
    if (userId !== uid) return;
    writeSeen(uid, seen);
    // Offline or refused: keep the keys so the next change sends them again.
    if (!ok) for (const key of keys) dirty.add(key);
  }

  /** Downloads every saved value (a new account on this device, or the first visit after this change). */
  async function pullAll(uid: string, dropUnknown: boolean) {
    const { data, error } = await deps.table().select("key,value,updated_at").eq("user_id", uid);
    if (error || !data) return;
    let changed = false;
    const seen: Record<string, string> = {};
    const remote = new Set<string>();
    for (const row of data) {
      if (!synced(row.key)) continue;
      remote.add(row.key);
      if (row.updated_at) seen[row.key] = row.updated_at;
      if (apply(row.key, row.value)) changed = true;
    }
    // The account is the source of truth: values it does not hold leave the device, after the new
    // ones are in place (the page never sees an empty kit in between).
    if (dropUnknown)
      for (const key of localKeys()) if (!remote.has(key) && remove(key)) changed = true;
    if (userId === uid) writeSeen(uid, seen);
    if (changed) deps.changed();
  }

  /** The same account as last time: only what changed since this device last saw it. */
  async function pullChanges(uid: string, seen: Record<string, string>) {
    const { data, error } = await deps.table().select("key,updated_at").eq("user_id", uid);
    if (error || !data) return;
    const remote = new Map<string, string>();
    for (const row of data) if (synced(row.key)) remote.set(row.key, row.updated_at ?? "");
    const wanted = [...remote].filter(([key, at]) => seen[key] !== at).map(([key]) => key);
    const next: Record<string, string> = {};
    for (const [key, at] of remote) if (seen[key] === at) next[key] = at;
    let changed = false;
    for (let i = 0; i < wanted.length; i += FETCH_GROUP) {
      const group = wanted.slice(i, i + FETCH_GROUP);
      const { data: rows, error: failed } = await deps
        .table()
        .select("key,value,updated_at")
        .eq("user_id", uid)
        .in("key", group);
      if (failed || !rows) return;
      for (const row of rows) {
        if (apply(row.key, row.value)) changed = true;
        if (row.updated_at) next[row.key] = row.updated_at;
      }
    }
    for (const key of localKeys()) {
      if (remote.has(key)) continue;
      if (key in seen) {
        // Saved here before and gone from the account since: removed on another device.
        if (remove(key)) changed = true;
      } else {
        // Made on this device and never saved (offline, or the page closed first): save it now.
        dirty.add(key);
      }
    }
    if (userId === uid) writeSeen(uid, next);
    if (changed) deps.changed();
    await flush();
  }

  async function accountIsEmpty(uid: string): Promise<boolean> {
    const { count, error } = await deps
      .table()
      .select("key", { count: "exact", head: true })
      .eq("user_id", uid);
    if (error) return false;
    return (count ?? 0) === 0;
  }

  async function run(uid: string) {
    const previous = storage.getItem(LAST_ACCOUNT);
    if (previous === uid) {
      userId = uid;
      const seen = readSeen(uid);
      if (seen) await pullChanges(uid, seen);
      else await pullAll(uid, true);
      return;
    }
    // Another account's kit (or a guest's leftovers) never mixes with this one: only a brand-new
    // account keeps what was made on the device before signing up.
    const empty = previous === null && (await accountIsEmpty(uid));
    if (!empty) {
      const keys = localKeys();
      for (const key of keys) storage.removeItem(key);
      if (keys.length) deps.changed();
    }
    userId = uid;
    storage.setItem(LAST_ACCOUNT, uid);
    storage.removeItem(SEEN);
    await pullAll(uid, false);
    if (empty) {
      for (const key of localKeys()) dirty.add(key);
      await flush();
    }
  }

  return {
    get userId() {
      return userId;
    },
    /** Adopts an account on this device; a second call for the same account shares the first. */
    adopt(uid: string): Promise<void> {
      if (adopting?.uid === uid) return adopting.done;
      const done = run(uid).catch(() => {
        /* offline: the device copy stays as it is */
      });
      adopting = { uid, done };
      return done;
    },
    /** Wipes an account's leftovers when its session has gone. */
    forget() {
      userId = null;
      dirty.clear();
      adopting = null;
      const keys = localKeys();
      for (const key of keys) storage.removeItem(key);
      storage.removeItem(LAST_ACCOUNT);
      storage.removeItem(SEEN);
      if (keys.length) deps.changed();
    },
    /** A write by the page: true when it should be saved. */
    track(key: string) {
      if (!userId || !synced(key)) return false;
      dirty.add(key);
      return true;
    },
    flush,
  };
}

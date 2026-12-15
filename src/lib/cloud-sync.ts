/**
 * Keeps every study-kit value that used to live only on the device in the
 * account's cloud store, so the same kit follows the student everywhere.
 *
 * Design note: the study hooks all read/write `window.localStorage` with
 * `rita_*` keys. Instead of rewriting each of them, we mirror those keys:
 *   - on sign-in we pull the account's saved values into localStorage (for the
 *     account already on this device, only the values that changed since)
 *   - every later write is pushed back (debounced) to `study_state`
 *   - on sign-out the local copy is cleared so nothing leaks between accounts
 * The rules live in `cloud-sync-core.ts`.
 */
import { supabase } from "@/integrations/supabase/legacy-client";
import { createMirror, type SyncStorage, type SyncTable } from "./cloud-sync-core";

let mirror: ReturnType<typeof createMirror> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function scheduleFlush() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void mirror?.flush();
  }, 700);
}

/** Installs the mirror on localStorage; the mirror itself writes through the original methods. */
function install() {
  const local = window.localStorage;
  const setItem = local.setItem.bind(local);
  const removeItem = local.removeItem.bind(local);
  const storage: SyncStorage = {
    get length() {
      return local.length;
    },
    key: (i) => local.key(i),
    getItem: (k) => local.getItem(k),
    setItem,
    removeItem,
  };
  const created = createMirror({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    table: () => (supabase.from as any)("study_state") as SyncTable,
    storage,
    changed: () => window.dispatchEvent(new Event("rita-cloud-sync")),
  });

  local.setItem = (key: string, value: string) => {
    setItem(key, value);
    if (created.track(key)) scheduleFlush();
  };
  local.removeItem = (key: string) => {
    removeItem(key);
    if (created.track(key)) scheduleFlush();
  };
  return created;
}

let readyPromise: Promise<void> | null = null;

/**
 * Installs the mirror and resolves once the signed-in account's own kit has
 * been loaded, so sample content is only added after real data has arrived.
 */
export function startCloudSync(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (readyPromise) return readyPromise;
  const sync = (mirror = install());

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "TOKEN_REFRESHED") return;
    const uid = session?.user?.id ?? null;
    if (!uid) {
      if (!sync.userId) return;
      sync.forget();
      return;
    }
    // Never await inside this callback — it can stall the auth client.
    void sync.adopt(uid);
  });

  readyPromise = (async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const uid = data.session?.user?.id ?? null;
      if (uid) {
        // Shared with the auth listener's call when it got there first.
        await sync.adopt(uid);
      } else if (window.localStorage.getItem("rj_last_account")) {
        // Session gone (signed out elsewhere or expired): never leave the
        // previous account's kit sitting on the device.
        sync.forget();
      }
    } catch {
      /* offline — the mirror still works locally */
    }
  })();

  window.addEventListener("beforeunload", () => {
    void sync.flush();
  });

  return readyPromise;
}

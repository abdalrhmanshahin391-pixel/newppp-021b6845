// A library page's translation, kept for every reader («ترجم الصفحة»). The first reader of a page in a
// language asks the model and pays as always; what passed the checks (pageBlocksProblem) is saved
// beside the lessons' translations (20261228120000_translated_texts.sql), and everyone after them
// reads it at once, for nothing. Only text the server itself read from book_pages comes here: never
// a private book's, nor a page whose text came from the browser. While the tables are not there,
// or cannot be read, every reader translates for themselves, as before. Tested with node.
import type { PageBlock } from "./book-page-translation.ts";

/** Goes up when the prompt changes enough that the kept pages should be written again. */
const VERSION = "1";
/** The most a kept text may hold (the table's own limit). */
const MAX_BODY = 60_000;
/** How long a reader waits for another one's translation of the same page. */
const WAIT_MS = 12_000;
const WAIT_STEP_MS = 1_000;

export type Shelf = {
  /** The server's own client: the functions refuse a learner's. */
  rpc: (
    name: string,
    args: Record<string, unknown>,
  ) => PromiseLike<{ data?: unknown; error: unknown }>;
  lang: string;
  /** The page's text exactly as the model is given it. */
  text: string;
  userId: string;
  sleep?: (ms: number) => Promise<void>;
};

export async function sharedPageKey(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(`book-page\u0003${VERSION}\u0003${text}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function readBody(body: unknown): PageBlock[] | null {
  try {
    const blocks = JSON.parse(String(body)) as unknown;
    return Array.isArray(blocks) && blocks.length ? (blocks as PageBlock[]) : null;
  } catch {
    return null;
  }
}

/** The kept page, and whether this reader is the one to translate it (asked for with `translate`). */
async function take(
  shelf: Shelf,
  key: string,
  translate: boolean,
): Promise<{ blocks: PageBlock[] | null; mine: boolean; stopped: boolean } | null> {
  try {
    const { data, error } = await shelf.rpc("translation_take", {
      p_lang: shelf.lang,
      p_keys: [key],
      p_user: shelf.userId,
      p_translate: translate,
    });
    if (error || !data) return null;
    const taken = data as {
      texts?: Record<string, string>;
      mine?: string[];
      stopped?: string | null;
    };
    return {
      blocks: taken.texts?.[key] ? readBody(taken.texts[key]) : null,
      mine: Boolean(taken.mine?.includes(key)),
      // A kept page that cannot be read is not waited for either.
      stopped: Boolean(taken.stopped || taken.texts?.[key]),
    };
  } catch {
    return null;
  }
}

/** The page as another reader had it translated, or null. */
export async function readSharedPage(shelf: Shelf): Promise<PageBlock[] | null> {
  return (await take(shelf, await sharedPageKey(shelf.text), false))?.blocks ?? null;
}

/**
 * Before the model is asked: the page, if another reader's translation came while this one waited;
 * else `keep`, to be called with this reader's translation (null when it failed or is not good
 * enough to be shared, so the next reader may try at once).
 */
export async function claimSharedPage(
  shelf: Shelf,
): Promise<{ blocks: PageBlock[] } | { keep: (blocks: PageBlock[] | null) => Promise<void> }> {
  const alone = { keep: async () => {} };
  const key = await sharedPageKey(shelf.text);
  const sleep = shelf.sleep ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  for (let waited = 0; ; waited += WAIT_STEP_MS) {
    const taken = await take(shelf, key, true);
    if (taken?.blocks) return { blocks: taken.blocks };
    if (taken?.mine) break;
    if (!taken || taken.stopped || waited >= WAIT_MS) return alone;
    await sleep(WAIT_STEP_MS);
  }
  return {
    keep: async (blocks) => {
      const body = blocks?.length ? JSON.stringify(blocks) : "";
      const good = Boolean(body) && body.length <= MAX_BODY;
      try {
        // No tokens to write down: the reader's own requests paid for them.
        const { error } = await shelf.rpc("translation_save", {
          p_lang: shelf.lang,
          p_texts: good ? { [key]: body } : {},
          p_failed: good ? [] : [key],
          p_input: 0,
          p_cached: 0,
          p_output: 0,
        });
        if (error)
          console.error("Book page translation not kept", String((error as Error).message));
      } catch (cause) {
        console.error("Book page translation not kept", String((cause as Error)?.name));
      }
    },
  };
}

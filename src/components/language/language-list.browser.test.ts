// Every language in the database reaches a learner's menus right after a page load, in a real
// browser. The account arrives a moment after the page does (the sign-in is read from the stored
// session), and that moment must not decide the list: a third language, such as French, was missing
// from the top bar and Settings for as long as the page stayed open. Real: the sign-in store, the
// language hook, the top bar's menu, the Settings lists and the automatic first language. Only the
// database is stubbed. Needs Playwright with Chromium (see language-switch.browser.test.ts).
import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build, type Plugin } from "esbuild";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const ORIGIN = "http://uzywa.test";
const MENU = "[data-rh-trigger]";
const TOP_BAR = "#bar [role=radio] .rh-lang-native";
const LEARNING = "#settings .set-item:last-of-type .set-row";
const OPTIONS = "[role=dialog] [role=option] bdi";

type Route = { fulfill: (options: { contentType: string; body: string }) => Promise<void> };
type Page = {
  route: (url: string, handler: (route: Route) => unknown) => Promise<void>;
  goto: (url: string) => Promise<unknown>;
  evaluate: <T>(fn: (arg: never) => T, arg?: unknown) => Promise<T>;
  waitForFunction: (
    fn: (arg: never) => boolean,
    arg?: unknown,
    options?: { timeout: number },
  ) => Promise<unknown>;
  waitForTimeout: (ms: number) => Promise<void>;
  waitForSelector: (selector: string) => Promise<unknown>;
  click: (selector: string) => Promise<void>;
};
type Browser = { newPage: () => Promise<Page>; close: () => Promise<void> };

async function launch(): Promise<Browser> {
  const name = process.env.PLAYWRIGHT_MODULE || "playwright";
  const { chromium } = (await import(name)) as { chromium: { launch: () => Promise<Browser> } };
  return chromium.launch();
}

// The database: three languages, one account. `window.db` is what a test changes and reads.
const DATABASE = `
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const row = (code, name_native, name_en, name_ar, sort) =>
  ({ code, name_native, name_en, name_ar, dir: "ltr", enabled: true, sort });
const saved = JSON.parse(localStorage.getItem("test-db") || "{}");
const db = (window.db = {
  learning: "de", listFails: 0, signedIn: true, reads: 0, saves: [], ...saved,
  languages: [
    row("en", "English", "English", "الإنجليزية", 10),
    row("de", "Deutsch", "German", "الألمانية", 20),
    row("fr", "Français", "French", "الفرنسية", 30),
  ],
});
const session = { access_token: "t", user: { id: "u1", user_metadata: {} } };
let heard = null;
window.signOut = () => heard?.("SIGNED_OUT", null);
const answers = {
  profiles: async () => ({
    data: { id: "u1", full_name: "A", username: "a", email: "", phone: null,
      learning_language: db.learning, legacy_language: "en" },
  }),
  user_roles: async () => ({ data: [{ role: "student" }] }),
  learning_languages: async () => {
    db.reads += 1;
    await wait(120);
    if (db.listFails > 0) { db.listFails -= 1; return { data: null, error: { message: "offline" } }; }
    return { data: db.languages, error: null };
  },
};
const table = (name) => {
  const query = { select: () => query, eq: () => query, order: () => query, maybeSingle: () => query,
    then: (ok, bad) => answers[name]().then(ok, bad) };
  return query;
};
const client = {
  from: table,
  rpc: async (name, args) => {
    if (name !== "set_learning_language") return { data: false };
    db.saves.push(args.p_code);
    db.learning = args.p_code;
    return { data: null, error: null };
  },
  auth: {
    onAuthStateChange: (listener) => { heard = listener; },
    getSession: async () => { await wait(60); return { data: { session: db.signedIn ? session : null } }; },
    refreshSession: async () => ({ data: { session: null } }),
  },
};
// The client is its own download on the site, so the first paint always happens without it.
const load = async () => { await wait(60); return client; };
export const getLegacySupabase = load;
export const getSupabase = load;
export const preloadSupabase = () => {};
`;

const stubs: Plugin = {
  name: "stubs",
  setup(b) {
    b.onResolve({ filter: /^@\/integrations\/supabase\/lazy$/ }, (a) => ({
      path: a.path,
      namespace: "stub",
    }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: DATABASE, loader: "js" }));
  },
};

const ENTRY = `
import { createElement as h, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { LANGUAGES_QUERY_KEY, useLearningLanguage } from "@/hooks/useLearningLanguage";
import { AutoLearningLanguage } from "@/components/language/AutoLearningLanguage";
import { LanguageMenu } from "@/components/language/LanguageMenu";
import { LanguageSettings } from "@/components/settings/LanguageSettings";

const client = new QueryClient();
window.refreshList = () => client.invalidateQueries({ queryKey: LANGUAGES_QUERY_KEY });
window.seen = [];
function Page() {
  const { user } = useAuth();
  const { code, language, languages, ready } = useLearningLanguage();
  const [open, setOpen] = useState(false);
  window.view = { signedIn: !!user, ready, code, name: language?.name_en ?? null,
    list: languages.map((item) => item.code) };
  window.seen.push(window.view);
  return h("div", null,
    h(AutoLearningLanguage),
    h("div", { id: "bar" }, user && h(LanguageMenu, { open, onOpenChange: setOpen })),
    h("div", { id: "settings" }, user && h(LanguageSettings, { lang: "en" })));
}
createRoot(document.getElementById("root")).render(
  h(QueryClientProvider, { client }, h(Page)));
`;

async function bundle(): Promise<string> {
  const result = await build({
    stdin: { contents: ENTRY, resolveDir: ROOT, loader: "tsx" },
    bundle: true,
    format: "iife",
    jsx: "automatic",
    alias: { "@": `${ROOT}src` },
    define: { "process.env.NODE_ENV": '"production"' },
    loader: { ".css": "empty" },
    plugins: [stubs],
    write: false,
    logLevel: "silent",
  });
  return result.outputFiles[0].text;
}

type View = {
  signedIn: boolean;
  ready: boolean;
  code: string | null;
  name: string | null;
  list: string[];
};
type Db = { learning: string | null; reads: number; saves: string[]; languages: unknown[] };
type TestWindow = {
  view: View;
  seen: View[];
  db: Db;
  signOut: () => void;
  refreshList: () => Promise<void>;
};

test("the learning languages come from the database once the account is known", async (t) => {
  let browser: Browser;
  try {
    browser = await launch();
  } catch (error) {
    if (process.env.CI) throw error;
    t.skip(`Playwright is not available here: ${String(error).slice(0, 120)}`);
    return;
  }
  const script = (await bundle()).replace(/<\/script/g, "<\\/script");

  /** A fresh visit: a device with these saved choices opens the page. */
  async function visit(db: object, speaks: "ar" | "en" | null): Promise<Page> {
    const page = await browser.newPage();
    const html = (body: string) => ({
      contentType: "text/html",
      body: `<!doctype html><meta charset="utf-8">${body}`,
    });
    await page.route(`${ORIGIN}/**`, (route) =>
      route.fulfill(html(`<div id="root"></div><script>${script}</script>`)),
    );
    await page.route(`${ORIGIN}/blank`, (route) => route.fulfill(html("")));
    await page.goto(`${ORIGIN}/blank`);
    await page.evaluate(
      ([saved, language]: [object, string | null]) => {
        localStorage.clear();
        localStorage.setItem("test-db", JSON.stringify(saved));
        if (language) localStorage.setItem("rita_learner_language", JSON.stringify(language));
      },
      [db, speaks] as never,
    );
    await page.goto(`${ORIGIN}/`);
    return page;
  }
  const until = (page: Page, check: string) =>
    page
      .waitForFunction(
        (source: string) => {
          const w = window as unknown as TestWindow;
          return !!w.view && (new Function("v", "w", `return ${source}`)(w.view, w) as boolean);
        },
        check,
        { timeout: 5000 },
      )
      .catch(async () => {
        const view = await page.evaluate(() => (window as unknown as TestWindow).view);
        assert.fail(`${check} never held; the page has ${JSON.stringify(view)}`);
      });
  const seen = (page: Page) => page.evaluate(() => (window as unknown as TestWindow).seen);
  const database = (page: Page) => page.evaluate(() => (window as unknown as TestWindow).db);
  const names = (page: Page, selector: string) =>
    page.evaluate(
      (css: string) => [...document.querySelectorAll(css)].map((item) => item.textContent),
      selector as never,
    );
  /** What Settings offers to learn, in the window its row opens. */
  const settings = async (page: Page) => {
    await page.click(LEARNING);
    await page.waitForSelector(OPTIONS);
    return names(page, OPTIONS);
  };
  const settled = `v.signedIn && v.ready`;

  try {
    await t.test("an English speaker finds French in the top bar and in Settings", async () => {
      const page = await visit({ learning: "de" }, "en");
      await until(page, settled);
      await page.click(MENU);
      await page.waitForSelector(TOP_BAR);
      assert.deepEqual(await names(page, TOP_BAR), ["Deutsch", "Français"]);
      await page.click(MENU);
      assert.deepEqual(await settings(page), ["Deutsch", "Français"], "Settings lists French");
    });

    await t.test("an Arabic speaker finds French too, and can pick it", async () => {
      const page = await visit({ learning: "de" }, null);
      await until(page, settled);
      await page.click(MENU);
      await page.waitForSelector(TOP_BAR);
      assert.deepEqual(await names(page, TOP_BAR), ["English", "Deutsch", "Français"]);
      await page.click("#bar [role=radio]:nth-child(3)");
      await until(page, `v.code === "fr" && v.name === "French"`);
      assert.deepEqual((await database(page)).saves, ["fr"]);
      assert.deepEqual(await settings(page), ["English", "Deutsch", "Français"]);
    });

    await t.test("a French learner stays on French while the list loads", async () => {
      const page = await visit({ learning: "fr" }, "en");
      await until(page, `${settled} && v.name === "French"`);
      await page.waitForTimeout(300);
      const views = (await seen(page)).filter((view) => view.ready && view.signedIn);
      assert.ok(views.length > 0);
      for (const view of views) {
        assert.equal(view.code, "fr", "no other language, and no «not chosen yet», on the way");
        assert.equal(view.name, "French", "the page is not called ready before the list is in");
      }
      assert.deepEqual((await database(page)).saves, [], "nothing changed the learner's language");
    });

    await t.test("a new account still gets its first language, once", async () => {
      const page = await visit({ learning: null }, null);
      await until(page, `v.code === "en"`);
      await page.waitForTimeout(300);
      assert.deepEqual((await database(page)).saves, ["en"]);
    });

    await t.test("the list is read once, again when an admin changes it", async () => {
      const page = await visit({ learning: "de" }, "en");
      await until(page, settled);
      await page.waitForTimeout(300);
      assert.equal((await database(page)).reads, 1, "every menu shares one answer");
      await page.evaluate(() => {
        const w = window as unknown as TestWindow;
        w.db.languages = w.db.languages.slice(0, 2);
        return w.refreshList();
      });
      await until(page, `v.list.join() === "en,de"`);
    });

    await t.test("a visitor and a signed-out learner never ask for the list", async () => {
      const visitor = await visit({ signedIn: false }, null);
      await until(visitor, `!v.signedIn && v.ready`);
      await visitor.waitForTimeout(200);
      assert.equal((await database(visitor)).reads, 0);

      const page = await visit({ learning: "fr" }, "en");
      await until(page, `${settled} && v.name === "French"`);
      await page.evaluate(() => (window as unknown as TestWindow).signOut());
      await until(page, `!v.signedIn && v.ready && v.code === null`);
      assert.equal((await database(page)).reads, 1);
    });
  } finally {
    await browser.close();
  }
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  badgeText,
  bodyBlocks,
  buildInbox,
  countsAsNew,
  pick,
  previewText,
  relativeTime,
  safeLink,
  textDir,
  unreadCount,
  type SiteNews,
} from "./site-news.ts";

const row = (over: Partial<SiteNews>): SiteNews => ({
  id: "x",
  kind: "news",
  title_ar: "عنوان",
  title_en: "Title",
  body_ar: "",
  body_en: "",
  image_path: null,
  art: null,
  link_url: null,
  link_label_ar: null,
  link_label_en: null,
  sort_order: 0,
  status: "published",
  published_at: "2026-12-10T10:00:00Z",
  created_at: "2026-12-10T10:00:00Z",
  ...over,
});

const welcome = [
  row({ id: "hello", kind: "welcome", sort_order: 1, published_at: "2026-12-15T00:00:00Z" }),
  row({ id: "guide", kind: "welcome", sort_order: 2, published_at: "2026-12-15T00:00:00Z" }),
];

test("a brand-new account sees the two welcome messages as new, hello first", () => {
  const old = row({ id: "old", published_at: "2026-12-14T00:00:00Z" });
  const inbox = buildInbox([old, ...welcome], [], "2026-12-20T09:00:00Z");
  assert.deepEqual(
    inbox.map((i) => i.id),
    ["hello", "guide", "old"],
  );
  assert.equal(unreadCount(inbox), 2, "red 2: news from before the account is already read");
  assert.equal(inbox[0].arrived_at, "2026-12-20T09:00:00Z", "welcome arrives when they join");
  assert.equal(inbox[2].unread, false);
});

test("news published after the account is made is new until read", () => {
  const fresh = row({ id: "fresh", published_at: "2026-12-21T00:00:00Z" });
  const inbox = buildInbox([fresh, ...welcome], ["hello"], "2026-12-20T09:00:00Z");
  assert.deepEqual(
    inbox.map((i) => [i.id, i.unread]),
    [
      ["fresh", true],
      ["hello", false],
      ["guide", true],
    ],
  );
  assert.equal(badgeText(unreadCount(inbox)), "2");
});

test("drafts never reach the inbox", () => {
  const inbox = buildInbox([row({ id: "d", status: "draft" }), ...welcome], [], null);
  assert.deepEqual(
    inbox.map((i) => i.id),
    ["hello", "guide"],
  );
});

test("welcome counts as new for accounts older than the inbox too", () => {
  assert.equal(countsAsNew(welcome[0], "2025-01-01T00:00:00Z"), true);
  assert.equal(countsAsNew(row({ published_at: "2025-01-01T00:00:00Z" }), "2026-01-01T00:00:00Z"), false);
});

test("image addresses come from the signed list", () => {
  const inbox = buildInbox([row({ image_path: "a.jpg" })], [], null, { "a.jpg": "https://x/a" });
  assert.equal(inbox[0].image_url, "https://x/a");
});

test("badge text", () => {
  assert.equal(badgeText(0), "");
  assert.equal(badgeText(2), "2");
  assert.equal(badgeText(12), "9+");
});

test("body: paragraphs and bullet lists", () => {
  assert.deepEqual(bodyBlocks("Hello\nthere\n\n• one\n- two\n\nBye"), [
    { type: "p", text: "Hello\nthere" },
    { type: "list", items: ["one", "two"] },
    { type: "p", text: "Bye" },
  ]);
  assert.equal(previewText("• one\n• two"), "one two");
  assert.equal(previewText("a".repeat(200), 10).length, 10);
});

test("language fallback and direction", () => {
  assert.equal(pick("مرحبا", "Hello", "ar"), "مرحبا");
  assert.equal(pick("", "Hello", "ar"), "Hello");
  assert.equal(pick("مرحبا", " ", "en"), "مرحبا");
  assert.equal(textDir("مرحبا Uzywa"), "rtl");
  assert.equal(textDir("Uzywa مرحبا"), "ltr");
});

test("only site paths and https links become buttons", () => {
  assert.equal(safeLink("/learn"), "/learn");
  assert.equal(safeLink("https://uzywa.com/books"), "https://uzywa.com/books");
  assert.equal(safeLink("//evil.com"), null);
  assert.equal(safeLink("javascript:alert(1)"), null);
  assert.equal(safeLink("http://uzywa.com"), null);
  assert.equal(safeLink(""), null);
});

test("relative time in both languages", () => {
  const now = Date.parse("2026-12-15T12:00:00Z");
  assert.equal(relativeTime("2026-12-15T11:59:40Z", "en", now), "Just now");
  assert.equal(relativeTime("2026-12-15T11:55:00Z", "ar", now), "قبل 5 دقائق");
  assert.equal(relativeTime("2026-12-15T10:00:00Z", "ar", now), "قبل ساعتين");
  assert.equal(relativeTime("2026-12-14T11:00:00Z", "ar", now), "مبارح");
  assert.equal(relativeTime("2026-12-12T11:00:00Z", "en", now), "3 days ago");
});

import assert from "node:assert/strict";
import test from "node:test";

// A small browser stand-in: local storage plus window events.
const store = new Map<string, string>();
const target = new EventTarget();
let blocked = false;
(globalThis as unknown as { window: unknown }).window = {
  localStorage: {
    getItem: (k: string) => {
      if (blocked) throw new Error("blocked");
      return store.get(k) ?? null;
    },
    setItem: (k: string, v: string) => {
      if (blocked) throw new Error("blocked");
      store.set(k, v);
    },
  },
  addEventListener: target.addEventListener.bind(target),
  removeEventListener: target.removeEventListener.bind(target),
  dispatchEvent: target.dispatchEvent.bind(target),
};

const consent = await import("./cookie-consent.ts");

test("only a well-formed stored choice counts", () => {
  assert.equal(consent.parseConsent(null), null);
  assert.equal(consent.parseConsent("yes"), null);
  assert.equal(consent.parseConsent('{"choice":"maybe"}'), null);
  assert.equal(consent.parseConsent('{"choice":"accepted","at":"x"}'), "accepted");
  assert.equal(consent.parseConsent('{"choice":"declined"}'), "declined");
});

test("nothing optional starts before Accept, and Decline starts nothing", () => {
  store.clear();
  assert.equal(consent.getConsent(), null);
  let started = 0;
  consent.whenOptionalAllowed(() => started++);
  consent.setConsent("declined");
  assert.equal(started, 0);
  assert.equal(consent.getConsent(), "declined");
  assert.equal(consent.optionalAllowed(), false);
  consent.setConsent("accepted");
  assert.equal(started, 1);
  consent.setConsent("accepted");
  assert.equal(started, 1, "it starts once");
  let later = 0;
  consent.whenOptionalAllowed(() => later++);
  assert.equal(later, 1, "already allowed: starts at once");
  const saved = JSON.parse(store.get(consent.CONSENT_KEY) ?? "{}");
  assert.equal(saved.choice, "accepted");
  assert.match(saved.at, /^\d{4}-\d{2}-\d{2}T/);
});

test("a stopped wait never starts", () => {
  consent.setConsent("declined");
  let started = 0;
  const stop = consent.whenOptionalAllowed(() => started++);
  stop();
  consent.setConsent("accepted");
  assert.equal(started, 0);
});

test("with storage blocked the choice still holds for the page", () => {
  store.clear();
  blocked = true;
  consent.setConsent("declined");
  assert.equal(consent.getConsent(), null);
  assert.equal(consent.currentConsent(), "declined");
  blocked = false;
});

test("the answer on this visit counts ahead of a stored one", () => {
  store.clear();
  store.set(consent.CONSENT_KEY, JSON.stringify({ choice: "accepted", at: "2026-12-01" }));
  blocked = true;
  consent.setConsent("declined");
  blocked = false;
  assert.equal(consent.getConsent(), "accepted");
  assert.equal(consent.currentConsent(), "declined");
  assert.equal(consent.optionalAllowed(), false);
  assert.equal(consent.answeredThisVisit(), true);
});

test("the banner waits on checkout, admin and the full-screen pages only", () => {
  for (const path of ["/", "/learn", "/pricing", "/books/abc", "/privacy-policy", "/login"])
    assert.equal(consent.bannerMayShow(path), true, path);
  for (const path of ["/checkout", "/admin/books", "/locked", "/rita-live", "/rita-study/x"])
    assert.equal(consent.bannerMayShow(path), false, path);
});

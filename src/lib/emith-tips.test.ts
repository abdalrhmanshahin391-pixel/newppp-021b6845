import assert from "node:assert/strict";
import test from "node:test";

const tips = await import("./emith-tips.ts");
const { EMITH_TIPS } = await import("./emith-tips-content.ts");

/** A storage stand-in; `blocked` throws on every call, like a locked-down private window. */
function storage() {
  const map = new Map<string, string>();
  let blocked = false;
  return {
    map,
    block: (on: boolean) => {
      blocked = on;
    },
    getItem: (k: string) => {
      if (blocked) throw new Error("blocked");
      return map.get(k) ?? null;
    },
    setItem: (k: string, v: string) => {
      if (blocked) throw new Error("blocked");
      map.set(k, v);
    },
  };
}

test("every tip has both languages, a topic and a known pose", () => {
  const ids = new Set<string>();
  for (const tip of EMITH_TIPS) {
    assert.ok(!ids.has(tip.id), `${tip.id} once`);
    ids.add(tip.id);
    for (const lang of ["en", "ar"] as const) {
      assert.ok(tip.text[lang].length > 20, `${tip.id} ${lang} text`);
      assert.ok(tip.text[lang].length < 200, `${tip.id} ${lang} short`);
      assert.ok(tip.topic[lang].length > 1, `${tip.id} ${lang} topic`);
      if (tip.action) assert.ok(tip.action.label[lang].length > 1, `${tip.id} ${lang} label`);
    }
    assert.ok(
      ["stand", "think", "idea", "teach", "cheer", "listen", "laptop"].includes(tip.pose),
      `${tip.id} pose`,
    );
    assert.ok(!/RitaJet|ritajet/i.test(JSON.stringify(tip)), `${tip.id} no old name`);
  }
  assert.ok(EMITH_TIPS.length >= 12, "a varied set");
  assert.equal(EMITH_TIPS.length, tips.TIP_COUNT, "TIP_COUNT matches the list");
});

test("a signed-in member who chose cookies before sees a tip; each visit moves on", () => {
  tips.resetTipMemory();
  const local = storage();
  const first = storage();
  const a = tips.beginVisit(first, local, { signedIn: true, consentStored: true });
  assert.deepEqual(a, { tip: 0, show: true, closed: false });
  // Moving between pages or reloading: the same visit, the same tip.
  assert.deepEqual(tips.beginVisit(first, local, { signedIn: true, consentStored: true }), a);
  // Opening the site again (a new tab session): the next tip.
  tips.resetTipMemory();
  const b = tips.beginVisit(storage(), local, { signedIn: true, consentStored: true });
  assert.equal(b.tip, 1);
  assert.equal(b.show, true);
});

test("the × hides it until the site is opened again", () => {
  tips.resetTipMemory();
  const local = storage();
  const session = storage();
  tips.beginVisit(session, local, { signedIn: true, consentStored: true });
  const closed = tips.closeVisit(session);
  assert.equal(closed?.closed, true);
  assert.equal(
    tips.beginVisit(session, local, { signedIn: true, consentStored: true }).closed,
    true,
    "still closed on the same visit",
  );
  tips.resetTipMemory();
  const again = tips.beginVisit(storage(), local, { signedIn: true, consentStored: true });
  assert.equal(again.closed, false, "back on the next visit");
  assert.equal(again.show, true);
});

test("no tips for a visit opened signed out, or before the cookie choice", () => {
  tips.resetTipMemory();
  const local = storage();
  const out = tips.beginVisit(storage(), local, { signedIn: false, consentStored: true });
  assert.equal(out.show, false);
  tips.resetTipMemory();
  const noChoice = tips.beginVisit(storage(), local, { signedIn: true, consentStored: false });
  assert.equal(noChoice.show, false);
  assert.equal(local.map.get(tips.NEXT_KEY), undefined, "a visit without the card keeps the order");
  // Signing in later on the same visit does not bring it.
  tips.resetTipMemory();
  const session = storage();
  tips.beginVisit(session, local, { signedIn: false, consentStored: true });
  assert.equal(
    tips.beginVisit(session, local, { signedIn: true, consentStored: true }).show,
    false,
  );
});

test("«Next tip» moves on now, and the order goes round", () => {
  tips.resetTipMemory();
  const local = storage();
  const session = storage();
  const count = 3;
  tips.beginVisit(session, local, { signedIn: true, consentStored: true, count });
  assert.equal(tips.nextTip(session, local, count)?.tip, 1);
  assert.equal(tips.nextTip(session, local, count)?.tip, 2);
  assert.equal(tips.nextTip(session, local, count)?.tip, 0, "round again");
  tips.resetTipMemory();
  assert.equal(
    tips.beginVisit(storage(), local, { signedIn: true, consentStored: true, count }).tip,
    1,
    "the next visit starts after the last one shown",
  );
});

test("with storage blocked the visit holds in the page's memory", () => {
  tips.resetTipMemory();
  const local = storage();
  const session = storage();
  local.block(true);
  session.block(true);
  const v = tips.beginVisit(session, local, { signedIn: true, consentStored: true });
  assert.equal(v.show, true);
  tips.closeVisit(session);
  assert.equal(tips.currentVisit(session)?.closed, true);
  assert.equal(tips.beginVisit(null, null, { signedIn: true, consentStored: true }).closed, true);
});

test("broken stored visits count as none", () => {
  assert.equal(tips.parseVisit(null), null);
  assert.equal(tips.parseVisit("x"), null);
  assert.equal(tips.parseVisit('{"tip":-1}'), null);
  assert.equal(tips.parseVisit('{"tip":1.5}'), null);
  assert.deepEqual(tips.parseVisit('{"tip":2,"show":true}'), { tip: 2, show: true, closed: false });
});

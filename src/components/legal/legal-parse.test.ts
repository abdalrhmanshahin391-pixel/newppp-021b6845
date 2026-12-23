import assert from "node:assert/strict";
import test from "node:test";
import { parseLegal } from "./legal-parse";
import { COPYRIGHT_EN } from "../../lib/copyright-content";
import { PRIVACY_EN, REFUND_EN, TERMS_EN } from "../../lib/legal-content";

test("legal documents split into numbered sections with lists", () => {
  const doc = parseLegal(
    "Last updated: 1 May\n\n1. First part\nHello.\n- one\n- two\n\n2. Second\nBye.",
  );
  assert.equal(doc.updated, "1 May");
  assert.deepEqual(
    doc.sections.map((s) => [s.id, s.title]),
    [
      ["section-1", "First part"],
      ["section-2", "Second"],
    ],
  );
  assert.deepEqual(
    doc.sections[0].blocks.map((b) => b.kind),
    ["p", "li", "li"],
  );
});

test("the published policies carry what a Merchant of Record reviews", () => {
  for (const text of [TERMS_EN, REFUND_EN, PRIVACY_EN]) {
    const doc = parseLegal(text);
    assert.ok(doc.updated, "has a last-updated date");
    assert.ok(doc.sections.length >= 9, "has its sections");
    assert.equal(doc.intro.length, 0, "nothing sits before the first heading");
    assert.match(text, /support@uzywa\.com/);
  }
  assert.match(
    TERMS_EN,
    /Our order process is conducted by our online reseller Dodo Payments\. Dodo Payments is the Merchant of Record for all our orders\./,
  );
  // One seller name on every page: Dodo Payments compares the site with the account holder.
  for (const text of [TERMS_EN, REFUND_EN, PRIVACY_EN, COPYRIGHT_EN]) {
    assert.match(text, /Laith Ahmad Omar Shahin/);
    assert.doesNotMatch(text, /Shaheen/);
    assert.match(text, /Yerevan, Armenia/);
    assert.doesNotMatch(text, /Amman, Jordan/);
  }
  assert.match(TERMS_EN, /US dollars \(USD\)/);
  assert.match(TERMS_EN, /renew automatically at the end of each billing period/);
  // Uzywa Lite bills every 3 months, 7 months or year, so the terms must not promise monthly only.
  assert.match(TERMS_EN, /3 months, 7 months or 1 year for Uzywa Lite/);
  assert.doesNotMatch(TERMS_EN + REFUND_EN, /trial allowance|end of the month you already paid/);
  assert.match(REFUND_EN, /14 days of any payment/);
  // Dodo Payments lets the seller refund for 30 days from the payment.
  assert.match(REFUND_EN, /up to 30 days after the payment/);
  assert.match(TERMS_EN, /no live classes, no human teachers or tutors/);
  assert.match(TERMS_EN, /not a companion, dating, counselling or advice service/);
  assert.match(TERMS_EN, /for language practice only/);
  assert.match(REFUND_EN, /books bought one by one/);
  // Where other people's works come from, and the licence that lets us use them.
  assert.match(COPYRIGHT_EN, /CC BY-SA 4\.0/);
  assert.match(COPYRIGHT_EN, /Blender Foundation/);
  // Payment providers turn down refund policies with conditions, so the guarantee has none.
  assert.doesNotMatch(
    REFUND_EN,
    /first payment for a plan and|as long as you have not used|if none of its requests/,
  );
  assert.match(PRIVACY_EN, /Signing in with Google/);
  assert.match(PRIVACY_EN, /name, your email address and your profile picture/);
  assert.match(
    PRIVACY_EN,
    /Google API Services User Data Policy, including its Limited Use requirements/,
  );
  assert.doesNotMatch(
    TERMS_EN + REFUND_EN + PRIVACY_EN,
    /flashcards you create, import|German-language practice labs|yearly pass|3-month/i,
  );
});

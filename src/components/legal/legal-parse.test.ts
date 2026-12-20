import assert from "node:assert/strict";
import test from "node:test";
import { parseLegal } from "./legal-parse";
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
  assert.match(TERMS_EN, /Abdlarhman Omar Ahmad Shaheen/);
  assert.match(TERMS_EN, /US dollars \(USD\)/);
  assert.match(TERMS_EN, /renew automatically at the end of each billing period/);
  // Uzywa Lite bills every 3 months, 7 months or year, so the terms must not promise monthly only.
  assert.match(TERMS_EN, /3 months, 7 months or 1 year for Uzywa Lite/);
  assert.doesNotMatch(TERMS_EN + REFUND_EN, /trial allowance|end of the month you already paid/);
  assert.match(REFUND_EN, /7 days of any payment/);
  // Dodo Payments takes refund requests for 7 days, and lets the seller refund for 30.
  assert.match(REFUND_EN, /up to 30 days after the payment/);
  assert.match(TERMS_EN, /no live classes, no human teachers or tutors/);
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

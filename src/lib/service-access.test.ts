import assert from "node:assert/strict";
import test from "node:test";
import {
  SERVICE_LOCKED_TEXT,
  isServiceLockedError,
  isServicePath,
  planIsPaid,
  serviceAccessOf,
} from "./service-access.ts";

test("pages that are a service are locked, pages that only show them are not", () => {
  for (const path of [
    "/rita-conversations",
    "/rita-live",
    "/rita-study",
    "/path-words/12",
    "/path-quiz/12",
    "/path-clips/12",
    "/books/abc/read",
    "/books/mine/abc",
    "/books/notebook",
    "/wordcraft",
    "/repeat",
    "/shadowing",
    "/study",
    "/study/pairs",
    "/study/lectures/new",
    "/share/deck-1",
    "/spaces",
    "/spaces/abc",
    "/join/CODE",
    "/rita-live/?x=1",
  ])
    assert.equal(isServicePath(path), true, path);
  for (const path of [
    "/",
    "/learn",
    "/rita-lessons",
    "/books",
    "/books/",
    "/games",
    "/pricing",
    "/checkout",
    "/settings",
    "/my-plan",
    "/profile",
    "/studying",
    "/admin/books",
  ])
    assert.equal(isServicePath(path), false, path);
});

test("only admins, proven paid plans and running offers have access", () => {
  const free = { price_cents: 0, yearly_cents: 0, once_cents: 0 };
  assert.equal(
    serviceAccessOf({ admin: false, provenPlan: free, runningOffer: false }).access,
    false,
  );
  assert.equal(
    serviceAccessOf({ admin: false, provenPlan: null, runningOffer: false }).access,
    false,
  );
  assert.equal(
    serviceAccessOf({ admin: true, provenPlan: null, runningOffer: false }).access,
    true,
  );
  assert.equal(
    serviceAccessOf({ admin: false, provenPlan: { price_cents: 999 }, runningOffer: false }).access,
    true,
  );
  assert.equal(
    serviceAccessOf({ admin: false, provenPlan: { once_cents: 4900 }, runningOffer: false }).access,
    true,
  );
  assert.equal(
    serviceAccessOf({ admin: false, provenPlan: free, runningOffer: true }).access,
    true,
  );
  assert.equal(planIsPaid({ yearly_cents: 1 }), true);
  assert.equal(planIsPaid(undefined), false);
});

test("a plan with open services lets everyone on it in, and nobody counts as paying for it", () => {
  const open = { price_cents: 0, services_open: true };
  assert.deepEqual(serviceAccessOf({ admin: false, provenPlan: open, runningOffer: false }), {
    access: true,
    admin: false,
    paid: false,
  });
  // Switched off, or a database without the setting yet: the older rule, subscribers only.
  for (const services_open of [false, null, undefined])
    assert.equal(
      serviceAccessOf({
        admin: false,
        provenPlan: { price_cents: 0, services_open },
        runningOffer: false,
      }).access,
      false,
    );
});

test("a refusal is recognised by its code", () => {
  assert.equal(isServiceLockedError(new Error(SERVICE_LOCKED_TEXT)), true);
  assert.equal(isServiceLockedError(new Error("lesson_subscription_required: x")), true);
  assert.equal(isServiceLockedError(new Error("network")), false);
});

import assert from "node:assert/strict";
import test from "node:test";
import { matchingSettings, settingsDate, settingsSection } from "./settings.ts";

test("settings search finds destinations in either language and rejects unknown sections", () => {
  assert.deepEqual(matchingSettings("كلمة السر"), ["security"]);
  assert.deepEqual(matchingSettings("فاتورة"), ["billing"]);
  assert.deepEqual(matchingSettings("password"), ["security"]);
  assert.deepEqual(matchingSettings("receipt"), ["billing"]);
  assert.deepEqual(matchingSettings("call time"), ["usage"]);
  assert.deepEqual(matchingSettings("nothing-like-this"), []);
  assert.equal(settingsSection("billing"), "billing");
  assert.equal(settingsSection(["billing"]), "account");
  assert.equal(settingsSection("__proto__"), "account");
});
test("settings dates reject missing or invalid values", () => {
  assert.equal(settingsDate("invalid", "ar"), null);
  assert.equal(settingsDate(null, "en"), null);
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  SETTINGS_SECTIONS,
  SETTINGS_TABS,
  settingsDate,
  settingsSection,
  settingsTab,
} from "./settings.ts";

test("every section's address opens a tab, and an unknown one opens the account", () => {
  const tabs = SETTINGS_TABS.map((tab) => tab.section);
  for (const section of SETTINGS_SECTIONS) assert.ok(tabs.includes(settingsTab(section)), section);
  assert.equal(settingsTab("security"), "account");
  assert.equal(settingsTab("usage"), "plan");
  assert.equal(settingsSection("billing"), "billing");
  assert.equal(settingsSection(["billing"]), "account");
  assert.equal(settingsSection("__proto__"), "account");
});
test("settings dates reject missing or invalid values", () => {
  assert.equal(settingsDate("invalid", "ar"), null);
  assert.equal(settingsDate(null, "en"), null);
});

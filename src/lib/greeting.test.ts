import assert from "node:assert/strict";
import test from "node:test";
import { helloFor } from "./greeting.ts";

test("helloFor uses the first name when there is one", () => {
  assert.equal(helloFor("  Shady Shaheen ", "klory.shaheen3", "a@b.c"), "Hi, Shady!");
});

test("helloFor falls back to the username, then the email's name", () => {
  assert.equal(helloFor("", "klory.shaheen3", "a@b.c"), "Hi, klory.shaheen3!");
  assert.equal(helloFor(null, null, "learner@example.com"), "Hi, learner!");
});

test("helloFor still says hello with nothing to go on", () => {
  assert.equal(helloFor(null, undefined, null), "Hi there!");
});

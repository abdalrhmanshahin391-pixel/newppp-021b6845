import assert from "node:assert/strict";
import test from "node:test";
import { isRobotCheckError } from "./robot-check";
import { ROBOT_CHECK_SITE_KEY } from "./robot-check-key";

test("the key in the code can only be a Site Key", () => {
  // Cloudflare's Secret Key starts the same way but is longer. It must never be here.
  assert.match(ROBOT_CHECK_SITE_KEY, /^(0x[\w-]{18,24})?$/);
});

test("the robot check's refusals are told apart from a wrong password", () => {
  assert.equal(isRobotCheckError({ code: "captcha_failed", message: "" }), true);
  assert.equal(isRobotCheckError({ message: "captcha verification process failed" }), true);
  assert.equal(isRobotCheckError({ code: "invalid_credentials", message: "Invalid login" }), false);
  assert.equal(isRobotCheckError(null), false);
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluatePasswordStrength,
  isValidEmail,
} from "../src/lib/auth/validation.ts";

test("isValidEmail validates standard addresses and rejects malformed ones", () => {
  assert.equal(isValidEmail("founder@arc.ai"), true);
  assert.equal(isValidEmail("user+tag@sub.domain.org"), true);
  assert.equal(isValidEmail("not-an-email"), false);
  assert.equal(isValidEmail("missing@domain"), false);
  assert.equal(isValidEmail(""), false);
});

test("evaluatePasswordStrength distinguishes weak, fair, and strong passwords", () => {
  const weak = evaluatePasswordStrength("abc");
  assert.equal(weak.valid, false);
  assert.equal(weak.score, 1);

  const fair = evaluatePasswordStrength("abcdefgh");
  assert.equal(fair.valid, false);
  assert.equal(fair.score, 2);

  const strong = evaluatePasswordStrength("ArcPlatform1");
  assert.equal(strong.valid, true);
  assert.equal(strong.score, 4);
});

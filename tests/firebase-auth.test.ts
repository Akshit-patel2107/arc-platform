import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluatePasswordStrength,
  isValidEmail,
  mapFirebaseAuthError,
} from "../src/lib/firebase/errors.ts";
import { verifyFirebaseIdToken } from "../src/lib/firebase/server-verify.ts";

test("Email and password strength validators enforce security requirements", () => {
  assert.equal(isValidEmail("founder@arc.ai"), true);
  assert.equal(isValidEmail("not-an-email"), false);

  const weak = evaluatePasswordStrength("password");
  assert.equal(weak.valid, false);
  assert.equal(weak.hasUpper, false);
  assert.equal(weak.hasNumber, false);

  const strong = evaluatePasswordStrength("ArcSecure2026");
  assert.equal(strong.valid, true);
  assert.equal(strong.score, 4);
});

test("Firebase auth error mapper translates sensitive codes cleanly", () => {
  assert.match(
    mapFirebaseAuthError({ code: "auth/email-already-in-use" }),
    /already exists/i
  );
  assert.match(
    mapFirebaseAuthError({ code: "auth/wrong-password" }),
    /Incorrect email or password/i
  );
  assert.match(
    mapFirebaseAuthError({ code: "auth/too-many-requests" }),
    /Too many attempts/i
  );
});

test("Server-side Firebase ID token verifier rejects unconfigured, malformed, and forged tokens", async () => {
  await assert.rejects(() => verifyFirebaseIdToken("bad.token", ""));
  await assert.rejects(() => verifyFirebaseIdToken("not-a-jwt", "arc-demo-project"));

  const fakeHeader = Buffer.from(JSON.stringify({ alg: "HS256", kid: "k1" })).toString(
    "base64url"
  );
  const fakePayload = Buffer.from(
    JSON.stringify({
      aud: "arc-demo-project",
      iss: "https://securetoken.google.com/arc-demo-project",
      sub: "uid-123",
      exp: Math.floor(Date.now() / 1000) + 3600,
      iat: Math.floor(Date.now() / 1000),
      email: "user@example.com",
    })
  ).toString("base64url");
  await assert.rejects(() =>
    verifyFirebaseIdToken(`${fakeHeader}.${fakePayload}.sig`, "arc-demo-project")
  );
});

import test from "node:test";
import assert from "node:assert/strict";
import { encryptSecret, decryptSecret, hashPassword, verifyPassword, signSessionToken, verifySessionToken, maskApiKey } from "../src/lib/security/crypto.ts";
import { isBlockedIpAddress, validateSafeExternalUrl } from "../src/lib/security/ssrf.ts";
import { redactSecrets } from "../src/lib/security/validation.ts";

test("AES-256-GCM encryption round-trip and key masking", () => {
  const raw = "AIzaSyExampleSecretKey1234567890";
  const encrypted = encryptSecret(raw);
  assert.notEqual(encrypted, raw);
  assert.equal(decryptSecret(encrypted), raw);
  assert.equal(maskApiKey(raw), "AIza••••7890");
});

test("Password hashing and verification", () => {
  const hash = hashPassword("StrongPass2026!");
  assert.equal(verifyPassword("StrongPass2026!", hash), true);
  assert.equal(verifyPassword("WrongPass!", hash), false);
});

test("Session token signing and tamper rejection", () => {
  const token = signSessionToken("user-1", "founder@arc.test", 3600);
  const parsed = verifySessionToken(token);
  assert.ok(parsed);
  assert.equal(parsed.userId, "user-1");

  const tampered = token.slice(0, -3) + "xxx";
  assert.equal(verifySessionToken(tampered), null);
});

test("SSRF blocks localhost, private CIDRs, and cloud metadata", async () => {
  assert.equal(isBlockedIpAddress("127.0.0.1"), true);
  assert.equal(isBlockedIpAddress("10.0.0.5"), true);
  assert.equal(isBlockedIpAddress("172.16.10.2"), true);
  assert.equal(isBlockedIpAddress("192.168.1.1"), true);
  assert.equal(isBlockedIpAddress("169.254.169.254"), true);
  assert.equal(isBlockedIpAddress("::1"), true);
  assert.equal(isBlockedIpAddress("::ffff:127.0.0.1"), true);
  assert.equal(isBlockedIpAddress("8.8.8.8"), false);

  await assert.rejects(() => validateSafeExternalUrl("http://localhost:3000/api"));
  await assert.rejects(() => validateSafeExternalUrl("http://169.254.169.254/latest/meta-data/"));
  await assert.rejects(() => validateSafeExternalUrl("file:///etc/passwd"));
});

test("Secret redaction strips API keys and bearer tokens", () => {
  const leaked = "Error calling API with key AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz1234 and Bearer eyJhbGciOiJIUzI1NiJ9";
  const clean = redactSecrets(leaked);
  assert.equal(clean.includes("AIzaSy"), false);
  assert.equal(clean.includes("eyJhbGci"), false);
});

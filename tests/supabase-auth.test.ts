import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluatePasswordStrength,
  isValidEmail,
  mapSupabaseAuthError,
} from "../src/lib/auth/validation.ts";
import {
  getSupabaseConfig,
  isSupabaseAuthConfigured,
} from "../src/lib/supabase/config.ts";

test("isValidEmail validates standard addresses and rejects malformed ones", () => {
  assert.equal(isValidEmail("founder@arc.ai"), true);
  assert.equal(isValidEmail("user+tag@sub.domain.org"), true);
  assert.equal(isValidEmail("not-an-email"), false);
  assert.equal(isValidEmail("missing@domain"), false);
  assert.equal(isValidEmail(""), false);
});

test("evaluatePasswordStrength distinguishes weak, fair, good, and strong passwords", () => {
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

test("mapSupabaseAuthError maps common Supabase & OAuth errors to clear messages", () => {
  assert.match(
    mapSupabaseAuthError("Invalid login credentials"),
    /Incorrect email or password/i
  );
  assert.match(
    mapSupabaseAuthError(new Error("User already registered")),
    /already exists/i
  );
  assert.match(
    mapSupabaseAuthError("access_denied"),
    /cancelled/i
  );
  assert.match(
    mapSupabaseAuthError("Email rate limit exceeded"),
    /Too many attempts/i
  );
});

test("Supabase config helpers reflect environment variables safely", () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  assert.equal(isSupabaseAuthConfigured(), false);
  assert.deepEqual(getSupabaseConfig(), { url: "", anonKey: "" });

  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "sb-anon-key-example";
  assert.equal(isSupabaseAuthConfigured(), true);
  assert.deepEqual(getSupabaseConfig(), {
    url: "https://example.supabase.co",
    anonKey: "sb-anon-key-example",
  });

  if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;

  if (prevKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevKey;
});

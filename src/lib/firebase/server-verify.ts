import crypto from "node:crypto";

export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
  signInProvider?: string;
}

interface JwkEntry {
  kid: string;
  kty: string;
  alg?: string;
  n?: string;
  e?: string;
  x5c?: string[];
}

const GOOGLE_JWKS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

let cachedJwks: { keys: JwkEntry[]; expiresAt: number } | null = null;

async function fetchGoogleSecureTokenJwks(): Promise<JwkEntry[]> {
  const now = Date.now();
  if (cachedJwks && cachedJwks.expiresAt > now) {
    return cachedJwks.keys;
  }

  const res = await fetch(GOOGLE_JWKS_URL, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Unable to fetch Firebase public verification keys (HTTP ${res.status}).`);
  }

  const cacheControl = res.headers.get("cache-control") ?? "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Number.parseInt(maxAgeMatch[1], 10) * 1000 : 300_000;

  const data = (await res.json()) as { keys?: JwkEntry[] };
  if (!Array.isArray(data.keys) || data.keys.length === 0) {
    throw new Error("Firebase JWKS response contained no keys.");
  }

  cachedJwks = { keys: data.keys, expiresAt: now + ttlMs };
  return data.keys;
}

export function isFirebaseServerConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim());
}

/**
 * Cryptographically verifies a Firebase Auth ID Token (RS256) against Google's official JWKS.
 * Never trusts unverified client-supplied UIDs or emails.
 */
export async function verifyFirebaseIdToken(
  idToken: string,
  expectedProjectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim()
): Promise<VerifiedFirebaseToken> {
  if (!expectedProjectId) {
    throw new Error("Firebase project ID is not configured on the server.");
  }

  const parts = idToken.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed Firebase ID token.");
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8")) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
    firebase?: { sign_in_provider?: string };
  };

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Invalid Firebase token header algorithm or key ID.");
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== expectedProjectId) {
    throw new Error("Firebase token audience mismatch.");
  }
  if (payload.iss !== `https://securetoken.google.com/${expectedProjectId}`) {
    throw new Error("Firebase token issuer mismatch.");
  }
  if (!payload.sub || typeof payload.sub !== "string" || payload.sub.length > 128) {
    throw new Error("Invalid Firebase subject UID.");
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error("Firebase session token has expired.");
  }
  if (!payload.iat || payload.iat > nowSec + 300) {
    throw new Error("Firebase token issued-at timestamp is invalid.");
  }
  if (!payload.email) {
    throw new Error("Authenticated Firebase account is missing an email address.");
  }

  const keys = await fetchGoogleSecureTokenJwks();
  const matchingKey = keys.find((k) => k.kid === header.kid);
  if (!matchingKey) {
    // Force refresh once in case of key rotation
    cachedJwks = null;
    const refreshed = await fetchGoogleSecureTokenJwks();
    const retryKey = refreshed.find((k) => k.kid === header.kid);
    if (!retryKey) {
      throw new Error("Unable to find matching Firebase signing key.");
    }
    verifySignature(headerB64, payloadB64, sigB64, retryKey);
  } else {
    verifySignature(headerB64, payloadB64, sigB64, matchingKey);
  }

  return {
    uid: payload.sub,
    email: payload.email.toLowerCase(),
    emailVerified: Boolean(payload.email_verified),
    name: payload.name,
    picture: payload.picture,
    signInProvider: payload.firebase?.sign_in_provider,
  };
}

function verifySignature(
  headerB64: string,
  payloadB64: string,
  sigB64: string,
  jwk: JwkEntry
): void {
  const publicKey = crypto.createPublicKey({
    key: jwk as unknown as crypto.JsonWebKey,
    format: "jwk",
  });
  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const ok = verifier.verify(publicKey, Buffer.from(sigB64, "base64url"));
  if (!ok) {
    throw new Error("Firebase ID token signature verification failed.");
  }
}

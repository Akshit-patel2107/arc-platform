import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

interface RuntimeSecrets {
  sessionSecret: string;
  encryptionKeyHex: string;
}

let cachedSecrets: RuntimeSecrets | null = null;

function getDataRoot(): string {
  const customDir = process.env.ARC_DATA_DIR?.trim();
  const root = customDir || path.join(process.cwd(), ".arc-data");
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true });
  }
  return root;
}

function getRuntimeSecrets(): RuntimeSecrets {
  if (cachedSecrets) return cachedSecrets;

  const envSession = process.env.ARC_SESSION_SECRET?.trim();
  const envEnc =
    process.env.ARC_ENCRYPTION_KEY?.trim() ||
    process.env.ARC_ENCRYPTION_SECRET?.trim();

  if (envSession && envSession.length >= 24 && envEnc && envEnc.length >= 32) {
    const keyHex = crypto.createHash("sha256").update(envEnc).digest("hex");
    cachedSecrets = { sessionSecret: envSession, encryptionKeyHex: keyHex };
    return cachedSecrets;
  }

  const secretPath = path.join(getDataRoot(), ".runtime-secrets.json");
  if (fs.existsSync(secretPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(secretPath, "utf8")) as RuntimeSecrets;
      if (parsed.sessionSecret && parsed.encryptionKeyHex) {
        cachedSecrets = parsed;
        return cachedSecrets;
      }
    } catch {
      // Fall through and regenerate cleanly
    }
  }

  const generated: RuntimeSecrets = {
    sessionSecret: envSession && envSession.length >= 24
      ? envSession
      : crypto.randomBytes(32).toString("hex"),
    encryptionKeyHex: envEnc && envEnc.length >= 32
      ? crypto.createHash("sha256").update(envEnc).digest("hex")
      : crypto.randomBytes(32).toString("hex"),
  };

  fs.writeFileSync(secretPath, JSON.stringify(generated, null, 2), { mode: 0o600 });
  cachedSecrets = generated;
  return cachedSecrets;
}

export function encryptSecret(plaintext: string): string {
  const { encryptionKeyHex } = getRuntimeSecrets();
  const key = Buffer.from(encryptionKeyHex, "hex");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [
    iv.toString("base64url"),
    authTag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

export function decryptSecret(payload: string): string {
  const parts = payload.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted secret format.");
  }
  const [ivStr, tagStr, dataStr] = parts;
  const { encryptionKeyHex } = getRuntimeSecrets();
  const key = Buffer.from(encryptionKeyHex, "hex");
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivStr, "base64url")
  );
  decipher.setAuthTag(Buffer.from(tagStr, "base64url"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataStr, "base64url")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, "hex");
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export interface SessionTokenPayload {
  userId: string;
  email: string;
  exp: number;
}

export function signSessionToken(userId: string, email: string, ttlSeconds = 60 * 60 * 24 * 7): string {
  const { sessionSecret } = getRuntimeSecrets();
  const payload: SessionTokenPayload = {
    userId,
    email,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", sessionSecret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionTokenPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const { sessionSecret } = getRuntimeSecrets();
  const expectedSig = crypto.createHmac("sha256", sessionSecret).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionTokenPayload;
    if (!parsed.userId || !parsed.email || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function generateId(): string {
  return crypto.randomUUID();
}

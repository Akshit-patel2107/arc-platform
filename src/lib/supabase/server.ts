import { cookies } from "next/headers";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import { generateId, hashPassword, signSessionToken } from "@/lib/security/crypto";
import { getSupabaseConfig, isSupabaseAuthConfigured } from "@/lib/supabase/config";

export async function createSupabaseServerClient() {
  if (!isSupabaseAuthConfigured()) return null;
  const { url, anonKey } = getSupabaseConfig();
  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Ignored when called from Server Component render context
        }
      },
    },
  });
}

export interface ProvisionedUserSession {
  userId: string;
  workspaceId: string;
  email: string;
  fullName: string;
  photoUrl: string | null;
  googleId: string | null;
  provider: string;
  sessionToken: string;
}

/**
 * Links or creates an isolated ARC user + personal workspace from a server-verified
 * Supabase User object. Never trusts client-supplied UIDs or emails.
 */
export function provisionOrLinkSupabaseUser(params: {
  supabaseUser: User;
  workspaceName?: string;
  ipAddress?: string;
}): ProvisionedUserSession {
  const { supabaseUser, workspaceName, ipAddress } = params;
  const email = (supabaseUser.email ?? "").trim().toLowerCase();
  if (!email) {
    throw new Error("Authenticated account is missing an email address.");
  }

  const meta = (supabaseUser.user_metadata ?? {}) as Record<string, unknown>;
  const appMeta = (supabaseUser.app_metadata ?? {}) as Record<string, unknown>;
  const googleIdentity = supabaseUser.identities?.find((i) => i.provider === "google");

  const googleId =
    (typeof googleIdentity?.id === "string" ? googleIdentity.id : null) ||
    (typeof meta.sub === "string" ? meta.sub : null);
  const fullName =
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    (typeof meta.name === "string" && meta.name.trim()) ||
    email.split("@")[0] ||
    "ARC User";
  const photoUrl =
    (typeof meta.avatar_url === "string" && meta.avatar_url) ||
    (typeof meta.picture === "string" && meta.picture) ||
    null;
  const provider =
    (typeof appMeta.provider === "string" && appMeta.provider) ||
    (googleIdentity ? "google" : "email");
  const emailVerified = Boolean(
    supabaseUser.email_confirmed_at || supabaseUser.confirmed_at || googleIdentity
  );

  const db = getDb();
  const existing = db
    .prepare("SELECT id, email, full_name FROM users WHERE oauth_sub = ? OR email = ?")
    .get(supabaseUser.id, email) as
    | { id: string; email: string; full_name: string }
    | undefined;

  let userId: string;
  let workspaceId: string;

  if (!existing) {
    userId = generateId();
    workspaceId = generateId();
    const wsName = workspaceName?.trim() || `${fullName.split(" ")[0]}'s Workspace`;
    const slug = `${wsName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")}-${userId.slice(0, 6)}`;

    // Unusable random hash for OAuth/Supabase-managed user
    const placeholderHash = hashPassword(generateId() + generateId());

    db.prepare(
      `INSERT INTO users (
        id, email, full_name, password_hash, role_title, onboarding_completed,
        oauth_sub, google_id, photo_url, auth_provider, email_verified
      ) VALUES (?, ?, ?, ?, 'Founder', 0, ?, ?, ?, ?, ?)`
    ).run(
      userId,
      email,
      fullName,
      placeholderHash,
      supabaseUser.id,
      googleId,
      photoUrl,
      provider,
      emailVerified ? 1 : 0
    );

    db.prepare(
      `INSERT INTO workspaces (id, name, slug, owner_id, plan, monthly_request_limit)
       VALUES (?, ?, ?, ?, 'free', 500)`
    ).run(workspaceId, wsName, slug, userId);

    db.prepare(
      `INSERT INTO workspace_members (id, workspace_id, user_id, role)
       VALUES (?, ?, ?, 'owner')`
    ).run(generateId(), workspaceId, userId);

    writeAuditLog({
      workspaceId,
      userId,
      action: "user.supabase_registered",
      resourceType: "user",
      resourceId: userId,
      details: { provider },
      ipAddress: ipAddress ?? null,
    });
  } else {
    userId = existing.id;
    db.prepare(
      `UPDATE users
       SET oauth_sub = COALESCE(oauth_sub, ?),
           google_id = COALESCE(google_id, ?),
           full_name = CASE WHEN full_name = '' THEN ? ELSE full_name END,
           photo_url = COALESCE(?, photo_url),
           auth_provider = ?,
           email_verified = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      supabaseUser.id,
      googleId,
      fullName,
      photoUrl,
      provider,
      emailVerified ? 1 : 0,
      userId
    );

    const ws = db
      .prepare(
        `SELECT w.id FROM workspaces w
         JOIN workspace_members wm ON wm.workspace_id = w.id
         WHERE wm.user_id = ?
         ORDER BY w.created_at ASC LIMIT 1`
      )
      .get(userId) as { id: string } | undefined;

    if (!ws) {
      workspaceId = generateId();
      db.prepare(
        `INSERT INTO workspaces (id, name, slug, owner_id, plan, monthly_request_limit)
         VALUES (?, ?, ?, ?, 'free', 500)`
      ).run(workspaceId, `${fullName.split(" ")[0]}'s Workspace`, `arc-${userId.slice(0, 6)}`, userId);
      db.prepare(
        `INSERT INTO workspace_members (id, workspace_id, user_id, role)
         VALUES (?, ?, ?, 'owner')`
      ).run(generateId(), workspaceId, userId);
    } else {
      workspaceId = ws.id;
    }

    writeAuditLog({
      workspaceId,
      userId,
      action: "user.supabase_logged_in",
      resourceType: "session",
      resourceId: userId,
      details: { provider },
      ipAddress: ipAddress ?? null,
    });
  }

  return {
    userId,
    workspaceId,
    email,
    fullName,
    photoUrl,
    googleId,
    provider,
    sessionToken: signSessionToken(userId, email),
  };
}

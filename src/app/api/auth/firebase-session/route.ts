import { NextResponse } from "next/server";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import { generateId, hashPassword, signSessionToken } from "@/lib/security/crypto";
import { sanitizeErrorMessage } from "@/lib/security/validation";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { SESSION_COOKIE_NAME, WORKSPACE_COOKIE_NAME } from "@/lib/auth/session";
import {
  isFirebaseServerConfigured,
  verifyFirebaseIdToken,
} from "@/lib/firebase/server-verify";

export async function POST(req: Request) {
  try {
    if (!isFirebaseServerConfigured()) {
      return NextResponse.json(
        { error: "Firebase authentication is not configured on the server." },
        { status: 503 }
      );
    }

    const ip = req.headers.get("x-forwarded-for") ?? "local";
    const rl = checkRateLimit(`fb-session:${ip}`, 25, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many session verification attempts. Try again shortly." },
        { status: 429 }
      );
    }

    const body = (await req.json()) as {
      idToken?: string;
      workspaceName?: string;
    };

    if (!body.idToken) {
      return NextResponse.json({ error: "Firebase ID token is required." }, { status: 400 });
    }

    // Cryptographically verify token server-side — never trust client UID/email
    const verified = await verifyFirebaseIdToken(body.idToken);

    const requireVerified =
      process.env.NEXT_PUBLIC_ARC_REQUIRE_EMAIL_VERIFIED !== "false";
    if (requireVerified && !verified.emailVerified) {
      return NextResponse.json(
        {
          error: "Please verify your email address before accessing your ARC workspace.",
          code: "EMAIL_NOT_VERIFIED",
        },
        { status: 403 }
      );
    }

    const db = getDb();
    let userRow = db
      .prepare("SELECT * FROM users WHERE firebase_uid = ? OR email = ?")
      .get(verified.uid, verified.email) as
      | { id: string; email: string; full_name: string; firebase_uid: string | null }
      | undefined;

    let userId: string;
    let workspaceId: string;

    if (!userRow) {
      userId = generateId();
      workspaceId = generateId();
      const displayName =
        verified.name?.trim() || verified.email.split("@")[0] || "ARC Builder";
      const wsName =
        body.workspaceName?.trim() || `${displayName.split(" ")[0]}'s Workspace`;
      const slug = `${wsName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")}-${userId.slice(0, 6)}`;

      // Generate an unusable random hash for Firebase-managed users (never stores real password)
      const placeholderHash = hashPassword(generateId() + generateId());

      db.prepare(
        `INSERT INTO users (
          id, email, full_name, password_hash, role_title, onboarding_completed,
          firebase_uid, photo_url, auth_provider, email_verified
        ) VALUES (?, ?, ?, ?, 'Founder', 0, ?, ?, ?, ?)`
      ).run(
        userId,
        verified.email,
        displayName,
        placeholderHash,
        verified.uid,
        verified.picture ?? null,
        verified.signInProvider ?? "firebase",
        verified.emailVerified ? 1 : 0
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
        action: "user.firebase_registered",
        resourceType: "user",
        resourceId: userId,
        details: { provider: verified.signInProvider ?? "firebase" },
        ipAddress: ip,
      });
    } else {
      userId = userRow.id;
      db.prepare(
        `UPDATE users
         SET firebase_uid = COALESCE(firebase_uid, ?),
             full_name = CASE WHEN full_name = '' THEN ? ELSE full_name END,
             photo_url = COALESCE(?, photo_url),
             auth_provider = ?,
             email_verified = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        verified.uid,
        verified.name?.trim() || verified.email.split("@")[0],
        verified.picture ?? null,
        verified.signInProvider ?? "firebase",
        verified.emailVerified ? 1 : 0,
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
        ).run(workspaceId, "ARC Workspace", `arc-${userId.slice(0, 6)}`, userId);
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
        action: "user.firebase_logged_in",
        resourceType: "session",
        resourceId: userId,
        details: { provider: verified.signInProvider ?? "firebase" },
        ipAddress: ip,
      });
    }

    const token = signSessionToken(userId, verified.email);
    const isHttps =
      req.headers.get("x-forwarded-proto") === "https" ||
      req.url.startsWith("https://");

    const res = NextResponse.json({
      authenticated: true,
      user: {
        id: userId,
        uid: verified.uid,
        email: verified.email,
        emailVerified: verified.emailVerified,
      },
      workspaceId,
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    res.cookies.set(WORKSPACE_COOKIE_NAME, workspaceId, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return res;
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 401 });
  }
}

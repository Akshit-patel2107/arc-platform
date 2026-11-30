import { NextResponse } from "next/server";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import { ensureDemoWorkspaceIfEnabled } from "@/lib/db/seed";
import type { UserRecord, WorkspaceRecord } from "@/lib/db/types";
import { signSessionToken, verifyPassword } from "@/lib/security/crypto";
import { LoginSchema, sanitizeErrorMessage } from "@/lib/security/validation";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { SESSION_COOKIE_NAME, WORKSPACE_COOKIE_NAME } from "@/lib/auth/session";

export async function POST(req: Request) {
  try {
    ensureDemoWorkspaceIfEnabled();
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    const rl = checkRateLimit(`login:${ip}`, 15, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Please wait a minute and try again." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid login credentials." },
        { status: 400 }
      );
    }

    const db = getDb();
    const email = parsed.data.email.toLowerCase();
    const user = db
      .prepare("SELECT * FROM users WHERE email = ?")
      .get(email) as UserRecord | undefined;

    if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
      return NextResponse.json(
        { error: "Incorrect email or password." },
        { status: 401 }
      );
    }

    const workspace = db
      .prepare(
        `SELECT w.* FROM workspaces w
         JOIN workspace_members wm ON wm.workspace_id = w.id
         WHERE wm.user_id = ?
         ORDER BY w.created_at ASC LIMIT 1`
      )
      .get(user.id) as WorkspaceRecord | undefined;

    writeAuditLog({
      workspaceId: workspace?.id ?? null,
      userId: user.id,
      action: "user.logged_in",
      resourceType: "session",
      resourceId: user.id,
      ipAddress: ip,
    });

    const token = signSessionToken(user.id, user.email);
    const res = NextResponse.json({
      user: { id: user.id, email: user.email, fullName: user.full_name },
      workspace: workspace ?? null,
    });

    const isHttps =
      req.headers.get("x-forwarded-proto") === "https" ||
      req.url.startsWith("https://");

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    if (workspace) {
      res.cookies.set(WORKSPACE_COOKIE_NAME, workspace.id, {
        httpOnly: true,
        sameSite: "lax",
        secure: isHttps,
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    }

    return res;
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 500 });
  }
}

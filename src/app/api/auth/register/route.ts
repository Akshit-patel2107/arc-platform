import { NextResponse } from "next/server";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import { ensureDemoWorkspaceIfEnabled } from "@/lib/db/seed";
import { generateId, hashPassword, signSessionToken } from "@/lib/security/crypto";
import { RegisterSchema, sanitizeErrorMessage } from "@/lib/security/validation";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { SESSION_COOKIE_NAME, WORKSPACE_COOKIE_NAME } from "@/lib/auth/session";

export async function POST(req: Request) {
  try {
    ensureDemoWorkspaceIfEnabled();
    const ip = req.headers.get("x-forwarded-for") ?? "local";
    const rl = checkRateLimit(`register:${ip}`, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please try again shortly." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid registration input." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const db = getDb();

    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const userId = generateId();
    const workspaceId = generateId();
    const wsName =
      parsed.data.workspaceName?.trim() || `${parsed.data.fullName.split(" ")[0]}'s Workspace`;
    const slug = `${wsName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")}-${userId.slice(0, 6)}`;

    db.prepare(
      `INSERT INTO users (id, email, full_name, password_hash, role_title, onboarding_completed)
       VALUES (?, ?, ?, ?, 'Founder', 0)`
    ).run(userId, email, parsed.data.fullName, hashPassword(parsed.data.password));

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
      action: "user.registered",
      resourceType: "user",
      resourceId: userId,
      details: { email },
      ipAddress: ip,
    });

    const token = signSessionToken(userId, email);
    const res = NextResponse.json({
      user: { id: userId, email, fullName: parsed.data.fullName },
      workspace: { id: workspaceId, name: wsName, slug, plan: "free" },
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
    res.cookies.set(WORKSPACE_COOKIE_NAME, workspaceId, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return res;
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 500 });
  }
}

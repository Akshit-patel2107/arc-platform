import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/session";
import { ensureDemoWorkspaceIfEnabled } from "@/lib/db/seed";
import { getDb } from "@/lib/db/sqlite";

export async function GET() {
  ensureDemoWorkspaceIfEnabled();
  const ctx = await getAuthContext();
  if (!ctx) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  return NextResponse.json({
    authenticated: true,
    user: ctx.user,
    workspace: ctx.workspace,
    role: ctx.role,
    workspaces: ctx.workspaces,
  });
}

export async function PATCH(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  const body = (await req.json()) as { fullName?: string; roleTitle?: string; onboardingCompleted?: boolean };
  const db = getDb();
  db.prepare(
    `UPDATE users
     SET full_name = COALESCE(?, full_name),
         role_title = COALESCE(?, role_title),
         onboarding_completed = COALESCE(?, onboarding_completed),
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    body.fullName?.trim() || null,
    body.roleTitle?.trim() || null,
    typeof body.onboardingCompleted === "boolean" ? (body.onboardingCompleted ? 1 : 0) : null,
    ctx.user.id
  );
  return NextResponse.json({ ok: true });
}

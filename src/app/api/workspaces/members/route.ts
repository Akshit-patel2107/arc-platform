import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import { generateId } from "@/lib/security/crypto";
import { sanitizeErrorMessage } from "@/lib/security/validation";
import type { WorkspaceRole } from "@/lib/db/types";

const VALID_ROLES: WorkspaceRole[] = ["owner", "admin", "developer", "member", "viewer"];

export async function GET() {
  try {
    const ctx = await requireAuthContext();
    const db = getDb();
    const members = db
      .prepare(
        `SELECT wm.id, wm.role, wm.created_at, u.id as user_id, u.email, u.full_name, u.role_title
         FROM workspace_members wm
         JOIN users u ON u.id = wm.user_id
         WHERE wm.workspace_id = ?
         ORDER BY wm.created_at ASC`
      )
      .all(ctx.workspace.id);

    return NextResponse.json({ members });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireAuthContext(["owner", "admin"]);
    const body = (await req.json()) as { email?: string; role?: WorkspaceRole };
    const email = (body.email ?? "").trim().toLowerCase();
    const role = body.role ?? "member";

    if (!email || !VALID_ROLES.includes(role) || role === "owner") {
      return NextResponse.json(
        { error: "Provide an existing registered user's email and a valid role (admin, developer, member, viewer)." },
        { status: 400 }
      );
    }

    const db = getDb();
    const user = db.prepare("SELECT id, email, full_name FROM users WHERE email = ?").get(email) as
      | { id: string; email: string; full_name: string }
      | undefined;

    if (!user) {
      return NextResponse.json(
        { error: "No ARC user exists with that email yet. Ask them to register first." },
        { status: 404 }
      );
    }

    const existing = db
      .prepare("SELECT id FROM workspace_members WHERE workspace_id = ? AND user_id = ?")
      .get(ctx.workspace.id, user.id);

    if (existing) {
      db.prepare("UPDATE workspace_members SET role = ? WHERE workspace_id = ? AND user_id = ?").run(
        role,
        ctx.workspace.id,
        user.id
      );
    } else {
      db.prepare(
        "INSERT INTO workspace_members (id, workspace_id, user_id, role) VALUES (?, ?, ?, ?)"
      ).run(generateId(), ctx.workspace.id, user.id, role);
    }

    writeAuditLog({
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      action: "workspace.member_updated",
      resourceType: "workspace_member",
      resourceId: user.id,
      details: { email, role },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

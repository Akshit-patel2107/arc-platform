import { NextResponse } from "next/server";
import { AuthError, requireAuthContext, WORKSPACE_COOKIE_NAME } from "@/lib/auth/session";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import { generateId } from "@/lib/security/crypto";
import { sanitizeErrorMessage } from "@/lib/security/validation";

export async function GET() {
  try {
    const ctx = await requireAuthContext();
    return NextResponse.json({
      activeWorkspace: ctx.workspace,
      role: ctx.role,
      workspaces: ctx.workspaces,
    });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireAuthContext();
    const body = (await req.json()) as { action?: "create" | "switch"; name?: string; workspaceId?: string };
    const db = getDb();

    const isHttps =
      req.headers.get("x-forwarded-proto") === "https" ||
      req.url.startsWith("https://");

    if (body.action === "switch") {
      const target = ctx.workspaces.find((w) => w.id === body.workspaceId);
      if (!target) {
        return NextResponse.json({ error: "Workspace not found or access denied." }, { status: 403 });
      }
      const res = NextResponse.json({ workspace: target });
      res.cookies.set(WORKSPACE_COOKIE_NAME, target.id, {
        httpOnly: true,
        sameSite: "lax",
        secure: isHttps,
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
      return res;
    }

    const name = (body.name ?? "").trim();
    if (name.length < 2 || name.length > 60) {
      return NextResponse.json(
        { error: "Workspace name must be between 2 and 60 characters." },
        { status: 400 }
      );
    }

    const wsId = generateId();
    const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${wsId.slice(0, 6)}`;

    db.prepare(
      `INSERT INTO workspaces (id, name, slug, owner_id, plan, monthly_request_limit)
       VALUES (?, ?, ?, ?, 'free', 500)`
    ).run(wsId, name, slug, ctx.user.id);

    db.prepare(
      `INSERT INTO workspace_members (id, workspace_id, user_id, role)
       VALUES (?, ?, ?, 'owner')`
    ).run(generateId(), wsId, ctx.user.id);

    writeAuditLog({
      workspaceId: wsId,
      userId: ctx.user.id,
      action: "workspace.created",
      resourceType: "workspace",
      resourceId: wsId,
      details: { name },
    });

    const created = db.prepare("SELECT * FROM workspaces WHERE id = ?").get(wsId);
    const res = NextResponse.json({ workspace: created }, { status: 201 });
    res.cookies.set(WORKSPACE_COOKIE_NAME, wsId, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

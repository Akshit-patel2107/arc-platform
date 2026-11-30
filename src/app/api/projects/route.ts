import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import { generateId } from "@/lib/security/crypto";
import { sanitizeErrorMessage } from "@/lib/security/validation";
import { ARC_PLANS } from "@/lib/design/tokens";

export async function GET() {
  try {
    const ctx = await requireAuthContext();
    const db = getDb();
    const projects = db
      .prepare(
        `SELECT p.*,
                (SELECT COUNT(*) FROM assistants a WHERE a.project_id = p.id) as assistant_count,
                (SELECT COUNT(*) FROM test_suites ts WHERE ts.project_id = p.id) as suite_count
         FROM projects p
         WHERE p.workspace_id = ?
         ORDER BY p.updated_at DESC`
      )
      .all(ctx.workspace.id);
    return NextResponse.json({ projects });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer", "member"]);
    const body = (await req.json()) as {
      name?: string;
      description?: string;
      projectType?: "assistant" | "evaluation" | "hybrid";
    };

    const name = (body.name ?? "").trim();
    if (name.length < 2 || name.length > 80) {
      return NextResponse.json(
        { error: "Project name must be between 2 and 80 characters." },
        { status: 400 }
      );
    }

    const db = getDb();
    const planLimits = ARC_PLANS[ctx.workspace.plan]?.limits ?? ARC_PLANS.free.limits;
    if (planLimits.maxProjects > 0) {
      const count = (
        db.prepare("SELECT COUNT(*) as cnt FROM projects WHERE workspace_id = ? AND status = 'active'").get(ctx.workspace.id) as { cnt: number }
      ).cnt;
      if (count >= planLimits.maxProjects) {
        return NextResponse.json(
          { error: `Your ${ctx.workspace.plan} plan allows up to ${planLimits.maxProjects} active projects.` },
          { status: 403 }
        );
      }
    }

    const id = generateId();
    const projectType = body.projectType ?? "hybrid";
    db.prepare(
      `INSERT INTO projects (id, workspace_id, name, description, project_type, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, ctx.workspace.id, name, (body.description ?? "").trim(), projectType, ctx.user.id);

    writeAuditLog({
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      action: "project.created",
      resourceType: "project",
      resourceId: id,
      details: { name, projectType },
    });

    const project = db.prepare("SELECT * FROM projects WHERE id = ?").get(id);
    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

export async function DELETE(req: Request) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer"]);
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Project ID is required." }, { status: 400 });

    const db = getDb();
    db.prepare("DELETE FROM projects WHERE id = ? AND workspace_id = ?").run(
      id,
      ctx.workspace.id
    );
    writeAuditLog({
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      action: "project.deleted",
      resourceType: "project",
      resourceId: id,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

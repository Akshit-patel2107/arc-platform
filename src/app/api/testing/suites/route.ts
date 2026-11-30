import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import { generateId } from "@/lib/security/crypto";
import { sanitizeErrorMessage } from "@/lib/security/validation";

export async function GET() {
  try {
    const ctx = await requireAuthContext();
    const db = getDb();

    const suites = db
      .prepare(
        `SELECT ts.*,
                a.name as assistant_name,
                ee.name as endpoint_name,
                (SELECT COUNT(*) FROM test_cases tc WHERE tc.test_suite_id = ts.id) as case_count
         FROM test_suites ts
         LEFT JOIN assistants a ON a.id = ts.assistant_id
         LEFT JOIN external_endpoints ee ON ee.id = ts.external_endpoint_id
         WHERE ts.workspace_id = ?
         ORDER BY ts.updated_at DESC`
      )
      .all(ctx.workspace.id);

    const cases = db
      .prepare(
        `SELECT * FROM test_cases WHERE workspace_id = ? ORDER BY created_at ASC`
      )
      .all(ctx.workspace.id);

    const runs = db
      .prepare(
        `SELECT tr.*, ts.name as suite_name
         FROM test_runs tr
         JOIN test_suites ts ON ts.id = tr.test_suite_id
         WHERE tr.workspace_id = ?
         ORDER BY tr.started_at DESC LIMIT 25`
      )
      .all(ctx.workspace.id);

    const results = db
      .prepare(
        `SELECT * FROM test_results WHERE workspace_id = ? ORDER BY created_at ASC`
      )
      .all(ctx.workspace.id);

    return NextResponse.json({ suites, cases, runs, results });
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
      targetType?: "assistant" | "external_endpoint";
      assistantId?: string | null;
      externalEndpointId?: string | null;
      projectId?: string | null;
    };

    const name = (body.name ?? "").trim();
    if (name.length < 2) {
      return NextResponse.json({ error: "Test suite name is required." }, { status: 400 });
    }

    const id = generateId();
    const db = getDb();
    const targetType = body.targetType ?? "assistant";

    db.prepare(
      `INSERT INTO test_suites (id, workspace_id, project_id, name, description, target_type, assistant_id, external_endpoint_id, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      ctx.workspace.id,
      body.projectId || null,
      name,
      (body.description ?? "").trim(),
      targetType,
      targetType === "assistant" ? body.assistantId || null : null,
      targetType === "external_endpoint" ? body.externalEndpointId || null : null,
      ctx.user.id
    );

    writeAuditLog({
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      action: "test_suite.created",
      resourceType: "test_suite",
      resourceId: id,
      details: { name, targetType },
    });

    const suite = db.prepare("SELECT * FROM test_suites WHERE id = ?").get(id);
    return NextResponse.json({ suite }, { status: 201 });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

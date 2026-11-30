import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import { generateId } from "@/lib/security/crypto";
import { AssistantCreateSchema, sanitizeErrorMessage } from "@/lib/security/validation";
import { ARC_PLANS } from "@/lib/design/tokens";

export async function GET() {
  try {
    const ctx = await requireAuthContext();
    const db = getDb();
    const assistants = db
      .prepare(
        `SELECT a.*,
                kb.name as knowledge_base_name,
                pc.display_name as provider_display_name,
                pc.status as provider_status
         FROM assistants a
         LEFT JOIN knowledge_bases kb ON kb.id = a.knowledge_base_id
         LEFT JOIN provider_connections pc ON pc.id = a.provider_connection_id
         WHERE a.workspace_id = ?
         ORDER BY a.updated_at DESC`
      )
      .all(ctx.workspace.id);

    return NextResponse.json({ assistants });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer", "member"]);
    const body = await req.json();
    const parsed = AssistantCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid assistant configuration." },
        { status: 400 }
      );
    }

    const db = getDb();
    const planLimits = ARC_PLANS[ctx.workspace.plan]?.limits ?? ARC_PLANS.free.limits;
    if (planLimits.maxAssistants > 0) {
      const count = (
        db
          .prepare(
            "SELECT COUNT(*) as cnt FROM assistants WHERE workspace_id = ? AND status != 'archived'"
          )
          .get(ctx.workspace.id) as { cnt: number }
      ).cnt;
      if (count >= planLimits.maxAssistants) {
        return NextResponse.json(
          {
            error: `Your ${ctx.workspace.plan} plan allows up to ${planLimits.maxAssistants} active assistants. Archive an unused assistant or upgrade.`,
          },
          { status: 403 }
        );
      }
    }

    const d = parsed.data;
    const id = generateId();

    db.prepare(
      `INSERT INTO assistants (
        id, workspace_id, project_id, name, description, system_instructions,
        provider_connection_id, provider, model_id, temperature, max_tokens, top_p,
        knowledge_base_id, enabled_tools_json, version, version_notes, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'draft', ?)`
    ).run(
      id,
      ctx.workspace.id,
      d.projectId || null,
      d.name,
      d.description,
      d.systemInstructions,
      d.providerConnectionId || null,
      d.provider,
      d.modelId,
      d.temperature,
      d.maxTokens,
      d.topP,
      d.knowledgeBaseId || null,
      JSON.stringify(d.enabledTools),
      d.versionNotes,
      ctx.user.id
    );

    writeAuditLog({
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      action: "assistant.created",
      resourceType: "assistant",
      resourceId: id,
      details: { name: d.name, provider: d.provider, modelId: d.modelId },
    });

    const assistant = db.prepare("SELECT * FROM assistants WHERE id = ?").get(id);
    return NextResponse.json({ assistant }, { status: 201 });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

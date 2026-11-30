import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import type { AssistantRecord } from "@/lib/db/types";
import { generateId } from "@/lib/security/crypto";
import { sanitizeErrorMessage } from "@/lib/security/validation";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer", "member"]);
    const { id } = await context.params;
    const body = (await req.json()) as {
      action?: "save" | "new_version" | "duplicate" | "archive" | "publish";
      name?: string;
      description?: string;
      systemInstructions?: string;
      providerConnectionId?: string | null;
      provider?: string;
      modelId?: string;
      temperature?: number;
      maxTokens?: number;
      topP?: number;
      knowledgeBaseId?: string | null;
      enabledTools?: string[];
      versionNotes?: string;
    };

    const db = getDb();
    const existing = db
      .prepare("SELECT * FROM assistants WHERE id = ? AND workspace_id = ?")
      .get(id, ctx.workspace.id) as AssistantRecord | undefined;

    if (!existing) {
      return NextResponse.json({ error: "Assistant not found." }, { status: 404 });
    }

    if (body.action === "archive") {
      db.prepare(
        "UPDATE assistants SET status = 'archived', updated_at = datetime('now') WHERE id = ? AND workspace_id = ?"
      ).run(id, ctx.workspace.id);
      writeAuditLog({
        workspaceId: ctx.workspace.id,
        userId: ctx.user.id,
        action: "assistant.archived",
        resourceType: "assistant",
        resourceId: id,
      });
      return NextResponse.json({ assistant: db.prepare("SELECT * FROM assistants WHERE id = ?").get(id) });
    }

    if (body.action === "publish") {
      db.prepare(
        "UPDATE assistants SET status = 'published', updated_at = datetime('now') WHERE id = ? AND workspace_id = ?"
      ).run(id, ctx.workspace.id);
      return NextResponse.json({ assistant: db.prepare("SELECT * FROM assistants WHERE id = ?").get(id) });
    }

    if (body.action === "duplicate" || body.action === "new_version") {
      const newId = generateId();
      const isNewVersion = body.action === "new_version";
      const nextVersion = isNewVersion ? existing.version + 1 : 1;
      const nextName = isNewVersion
        ? body.name ?? existing.name
        : `${body.name ?? existing.name} (Copy)`;

      db.prepare(
        `INSERT INTO assistants (
          id, workspace_id, project_id, name, description, system_instructions,
          provider_connection_id, provider, model_id, temperature, max_tokens, top_p,
          knowledge_base_id, enabled_tools_json, version, version_notes, parent_assistant_id, status, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)`
      ).run(
        newId,
        ctx.workspace.id,
        existing.project_id,
        nextName,
        body.description ?? existing.description,
        body.systemInstructions ?? existing.system_instructions,
        body.providerConnectionId !== undefined
          ? body.providerConnectionId
          : existing.provider_connection_id,
        body.provider ?? existing.provider,
        body.modelId ?? existing.model_id,
        body.temperature ?? existing.temperature,
        body.maxTokens ?? existing.max_tokens,
        body.topP ?? existing.top_p,
        body.knowledgeBaseId !== undefined ? body.knowledgeBaseId : existing.knowledge_base_id,
        body.enabledTools ? JSON.stringify(body.enabledTools) : existing.enabled_tools_json,
        nextVersion,
        body.versionNotes ?? (isNewVersion ? `Version ${nextVersion}` : "Duplicated assistant"),
        isNewVersion ? existing.id : null,
        ctx.user.id
      );

      writeAuditLog({
        workspaceId: ctx.workspace.id,
        userId: ctx.user.id,
        action: isNewVersion ? "assistant.versioned" : "assistant.duplicated",
        resourceType: "assistant",
        resourceId: newId,
        details: { sourceId: existing.id, version: nextVersion },
      });

      const created = db.prepare("SELECT * FROM assistants WHERE id = ?").get(newId);
      return NextResponse.json({ assistant: created }, { status: 201 });
    }

    // Standard save in place
    db.prepare(
      `UPDATE assistants
       SET name = ?, description = ?, system_instructions = ?,
           provider_connection_id = ?, provider = ?, model_id = ?,
           temperature = ?, max_tokens = ?, top_p = ?,
           knowledge_base_id = ?, enabled_tools_json = ?,
           version_notes = ?, updated_at = datetime('now')
       WHERE id = ? AND workspace_id = ?`
    ).run(
      (body.name ?? existing.name).trim(),
      body.description ?? existing.description,
      body.systemInstructions ?? existing.system_instructions,
      body.providerConnectionId !== undefined
        ? body.providerConnectionId
        : existing.provider_connection_id,
      body.provider ?? existing.provider,
      body.modelId ?? existing.model_id,
      body.temperature ?? existing.temperature,
      body.maxTokens ?? existing.max_tokens,
      body.topP ?? existing.top_p,
      body.knowledgeBaseId !== undefined ? body.knowledgeBaseId : existing.knowledge_base_id,
      body.enabledTools ? JSON.stringify(body.enabledTools) : existing.enabled_tools_json,
      body.versionNotes ?? existing.version_notes,
      id,
      ctx.workspace.id
    );

    const updated = db.prepare("SELECT * FROM assistants WHERE id = ?").get(id);
    return NextResponse.json({ assistant: updated });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer"]);
    const { id } = await context.params;
    const db = getDb();
    db.prepare("DELETE FROM assistants WHERE id = ? AND workspace_id = ?").run(
      id,
      ctx.workspace.id
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

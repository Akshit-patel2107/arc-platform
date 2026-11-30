import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import { decryptSecret } from "@/lib/security/crypto";
import { sanitizeErrorMessage } from "@/lib/security/validation";
import { validateProviderKey } from "@/lib/ai/providers";
import type { ProviderConnectionRecord, ProviderType } from "@/lib/db/types";

export async function PATCH(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer"]);
    const { id } = await context.params;
    const db = getDb();
    const row = db
      .prepare("SELECT * FROM provider_connections WHERE id = ? AND workspace_id = ?")
      .get(id, ctx.workspace.id) as ProviderConnectionRecord | undefined;

    if (!row) {
      return NextResponse.json({ error: "Connection not found." }, { status: 404 });
    }

    const rawKey = decryptSecret(row.encrypted_api_key);
    const check = await validateProviderKey({
      provider: row.provider as ProviderType,
      apiKey: rawKey,
      baseUrl: row.base_url,
    });

    const status = check.valid ? "connected" : "error";
    db.prepare(
      `UPDATE provider_connections
       SET status = ?, last_validated_at = datetime('now'), last_error = ?, updated_at = datetime('now')
       WHERE id = ? AND workspace_id = ?`
    ).run(status, check.valid ? null : check.message, id, ctx.workspace.id);

    return NextResponse.json({ valid: check.valid, message: check.message, status });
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

    db.prepare(
      `UPDATE provider_connections SET status = 'revoked', updated_at = datetime('now')
       WHERE id = ? AND workspace_id = ?`
    ).run(id, ctx.workspace.id);

    writeAuditLog({
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      action: "provider_connection.revoked",
      resourceType: "provider_connection",
      resourceId: id,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

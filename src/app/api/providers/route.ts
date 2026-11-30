import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import { encryptSecret, generateId, maskApiKey } from "@/lib/security/crypto";
import { ProviderConnectionSchema, sanitizeErrorMessage } from "@/lib/security/validation";
import { PROVIDER_SPECS, validateProviderKey } from "@/lib/ai/providers";
import type { ProviderType } from "@/lib/db/types";

export async function GET() {
  try {
    const ctx = await requireAuthContext();
    const db = getDb();
    // NEVER select encrypted_api_key for API responses
    const connections = db
      .prepare(
        `SELECT id, workspace_id, provider, display_name, base_url, key_hint, status, last_validated_at, last_error, created_at, updated_at
         FROM provider_connections
         WHERE workspace_id = ? AND status != 'revoked'
         ORDER BY updated_at DESC`
      )
      .all(ctx.workspace.id);

    return NextResponse.json({
      connections,
      specs: Object.values(PROVIDER_SPECS),
    });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer"]);
    const body = (await req.json()) as Record<string, unknown>;
    const skipRemoteCheck = body.skipValidation === true;

    const parsed = ProviderConnectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid provider connection fields." },
        { status: 400 }
      );
    }

    const { provider, displayName, apiKey, baseUrl } = parsed.data;

    let status: "connected" | "error" | "pending" = "pending";
    let lastError: string | null = null;
    let lastValidatedAt: string | null = null;

    if (!skipRemoteCheck) {
      const check = await validateProviderKey({
        provider: provider as ProviderType,
        apiKey,
        baseUrl: baseUrl || null,
      });
      if (check.valid) {
        status = "connected";
        lastValidatedAt = new Date().toISOString();
      } else {
        return NextResponse.json(
          {
            error: `Credential check failed: ${check.message}`,
          },
          { status: 400 }
        );
      }
    }

    const id = generateId();
    const encrypted = encryptSecret(apiKey);
    const hint = maskApiKey(apiKey);

    const db = getDb();
    db.prepare(
      `INSERT INTO provider_connections (id, workspace_id, provider, display_name, base_url, encrypted_api_key, key_hint, status, last_validated_at, last_error, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      ctx.workspace.id,
      provider,
      displayName,
      baseUrl || null,
      encrypted,
      hint,
      status,
      lastValidatedAt,
      lastError,
      ctx.user.id
    );

    writeAuditLog({
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      action: "provider_connection.created",
      resourceType: "provider_connection",
      resourceId: id,
      details: { provider, displayName, keyHint: hint, status },
    });

    const created = db
      .prepare(
        `SELECT id, workspace_id, provider, display_name, base_url, key_hint, status, last_validated_at, last_error, created_at
         FROM provider_connections WHERE id = ?`
      )
      .get(id);

    return NextResponse.json({ connection: created }, { status: 201 });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

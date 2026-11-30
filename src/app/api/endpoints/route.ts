import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import { encryptSecret, generateId } from "@/lib/security/crypto";
import { validateSafeExternalUrl } from "@/lib/security/ssrf";
import { ExternalEndpointSchema, sanitizeErrorMessage } from "@/lib/security/validation";

export async function GET() {
  try {
    const ctx = await requireAuthContext();
    const db = getDb();
    // Never return encrypted_auth_secret to browser
    const endpoints = db
      .prepare(
        `SELECT id, workspace_id, name, endpoint_url, http_method, auth_type, auth_header_name, headers_json, request_template, response_path, timeout_ms, authorization_confirmed, created_at, updated_at
         FROM external_endpoints
         WHERE workspace_id = ?
         ORDER BY updated_at DESC`
      )
      .all(ctx.workspace.id);

    return NextResponse.json({ endpoints });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer"]);
    const body = await req.json();
    const parsed = ExternalEndpointSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid external endpoint settings." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    // Enforce SSRF & DNS policy before saving
    await validateSafeExternalUrl(d.endpointUrl);

    const id = generateId();
    const encryptedSecret = d.authSecret ? encryptSecret(d.authSecret) : null;
    const db = getDb();

    db.prepare(
      `INSERT INTO external_endpoints (
        id, workspace_id, name, endpoint_url, http_method, auth_type,
        encrypted_auth_secret, auth_header_name, headers_json,
        request_template, response_path, timeout_ms, authorization_confirmed, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(
      id,
      ctx.workspace.id,
      d.name,
      d.endpointUrl,
      d.httpMethod,
      d.authType,
      encryptedSecret,
      d.authHeaderName,
      JSON.stringify(d.headersJson),
      d.requestTemplate,
      d.responsePath,
      d.timeoutMs,
      ctx.user.id
    );

    writeAuditLog({
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      action: "external_endpoint.created",
      resourceType: "external_endpoint",
      resourceId: id,
      details: { name: d.name, endpointUrl: d.endpointUrl, method: d.httpMethod },
    });

    const endpoint = db
      .prepare(
        `SELECT id, workspace_id, name, endpoint_url, http_method, auth_type, auth_header_name, headers_json, request_template, response_path, timeout_ms, authorization_confirmed, created_at
         FROM external_endpoints WHERE id = ?`
      )
      .get(id);

    return NextResponse.json({ endpoint }, { status: 201 });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 400;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

export async function DELETE(req: Request) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer"]);
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Endpoint ID required." }, { status: 400 });

    const db = getDb();
    db.prepare("DELETE FROM external_endpoints WHERE id = ? AND workspace_id = ?").run(
      id,
      ctx.workspace.id
    );
    writeAuditLog({
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      action: "external_endpoint.deleted",
      resourceType: "external_endpoint",
      resourceId: id,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

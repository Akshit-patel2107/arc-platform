import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import type { AssistantRecord, DeploymentRecord } from "@/lib/db/types";
import { encryptSecret, generateId } from "@/lib/security/crypto";
import { sanitizeErrorMessage } from "@/lib/security/validation";

export async function GET() {
  try {
    const ctx = await requireAuthContext();
    const db = getDb();
    const deployments = db
      .prepare(
        `SELECT d.id, d.workspace_id, d.assistant_id, d.public_slug, d.status, d.access_mode,
                d.allowed_domains_json, d.daily_message_limit, d.widget_config_json,
                d.created_at, d.updated_at, a.name as assistant_name, a.version as assistant_version, a.model_id
         FROM deployments d
         JOIN assistants a ON a.id = d.assistant_id
         WHERE d.workspace_id = ?
         ORDER BY d.updated_at DESC`
      )
      .all(ctx.workspace.id);

    return NextResponse.json({ deployments });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer"]);
    const body = (await req.json()) as {
      assistantId?: string;
      accessMode?: "public" | "private_token";
      allowedDomains?: string[];
      dailyMessageLimit?: number;
      widgetConfig?: {
        accentColor?: string;
        title?: string;
        welcomeMessage?: string;
        position?: "bottom-right" | "bottom-left";
      };
    };

    if (!body.assistantId) {
      return NextResponse.json({ error: "Select an assistant to deploy." }, { status: 400 });
    }

    const db = getDb();
    const assistant = db
      .prepare("SELECT * FROM assistants WHERE id = ? AND workspace_id = ?")
      .get(body.assistantId, ctx.workspace.id) as AssistantRecord | undefined;

    if (!assistant) {
      return NextResponse.json({ error: "Assistant not found." }, { status: 404 });
    }

    const deploymentId = generateId();
    const publicSlug = `${assistant.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 24)}-${crypto.randomBytes(3).toString("hex")}`;

    const accessMode = body.accessMode === "private_token" ? "private_token" : "public";
    const rawAccessToken =
      accessMode === "private_token" ? `arc_dep_${crypto.randomBytes(16).toString("hex")}` : null;

    const widgetConfig = {
      accentColor: body.widgetConfig?.accentColor || "#C9B8A7",
      title: body.widgetConfig?.title || assistant.name,
      welcomeMessage:
        body.widgetConfig?.welcomeMessage || `Hello! Ask ${assistant.name} anything.`,
      position: body.widgetConfig?.position || "bottom-right",
    };

    db.prepare(
      `INSERT INTO deployments (
        id, workspace_id, assistant_id, public_slug, status, access_mode,
        encrypted_access_token, allowed_domains_json, daily_message_limit, widget_config_json, created_by
      ) VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)`
    ).run(
      deploymentId,
      ctx.workspace.id,
      assistant.id,
      publicSlug,
      accessMode,
      rawAccessToken ? encryptSecret(rawAccessToken) : null,
      JSON.stringify(body.allowedDomains ?? []),
      Math.min(Math.max(body.dailyMessageLimit ?? 250, 10), 10000),
      JSON.stringify(widgetConfig),
      ctx.user.id
    );

    db.prepare(
      "UPDATE assistants SET status = 'published', updated_at = datetime('now') WHERE id = ?"
    ).run(assistant.id);

    writeAuditLog({
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      action: "deployment.published",
      resourceType: "deployment",
      resourceId: deploymentId,
      details: { assistantId: assistant.id, publicSlug, accessMode },
    });

    const deployment = db
      .prepare(
        `SELECT id, workspace_id, assistant_id, public_slug, status, access_mode, allowed_domains_json, daily_message_limit, widget_config_json, created_at
         FROM deployments WHERE id = ?`
      )
      .get(deploymentId);

    return NextResponse.json(
      {
        deployment,
        issuedPrivateToken: rawAccessToken,
      },
      { status: 201 }
    );
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer"]);
    const body = (await req.json()) as {
      id?: string;
      status?: "active" | "paused" | "revoked";
      allowedDomains?: string[];
      dailyMessageLimit?: number;
      widgetConfig?: Record<string, unknown>;
    };

    if (!body.id) {
      return NextResponse.json({ error: "Deployment ID required." }, { status: 400 });
    }

    const db = getDb();
    const existing = db
      .prepare("SELECT * FROM deployments WHERE id = ? AND workspace_id = ?")
      .get(body.id, ctx.workspace.id) as DeploymentRecord | undefined;

    if (!existing) {
      return NextResponse.json({ error: "Deployment not found." }, { status: 404 });
    }

    db.prepare(
      `UPDATE deployments
       SET status = COALESCE(?, status),
           allowed_domains_json = COALESCE(?, allowed_domains_json),
           daily_message_limit = COALESCE(?, daily_message_limit),
           widget_config_json = COALESCE(?, widget_config_json),
           updated_at = datetime('now')
       WHERE id = ? AND workspace_id = ?`
    ).run(
      body.status ?? null,
      body.allowedDomains ? JSON.stringify(body.allowedDomains) : null,
      body.dailyMessageLimit ?? null,
      body.widgetConfig ? JSON.stringify(body.widgetConfig) : null,
      body.id,
      ctx.workspace.id
    );

    writeAuditLog({
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      action: `deployment.${body.status ?? "updated"}`,
      resourceType: "deployment",
      resourceId: body.id,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

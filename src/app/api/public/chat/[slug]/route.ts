import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/sqlite";
import type { AssistantRecord, DeploymentRecord } from "@/lib/db/types";
import { decryptSecret, generateId } from "@/lib/security/crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { sanitizeErrorMessage } from "@/lib/security/validation";
import { runAssistantTurn } from "@/lib/ai/assistant-runner";
import type { ChatTurn } from "@/lib/ai/providers";

function isOriginAllowed(allowedDomains: string[], originOrReferer: string | null): boolean {
  if (allowedDomains.length === 0) return true;
  if (!originOrReferer) return false;
  try {
    const host = new URL(originOrReferer).hostname.toLowerCase();
    return allowedDomains.some((d) => {
      const clean = d.trim().toLowerCase();
      return clean === host || host.endsWith(`.${clean}`);
    });
  } catch {
    return false;
  }
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const db = getDb();
  const dep = db
    .prepare(
      `SELECT d.id, d.public_slug, d.status, d.access_mode, d.widget_config_json, a.name as assistant_name, a.description as assistant_description
       FROM deployments d
       JOIN assistants a ON a.id = d.assistant_id
       WHERE d.public_slug = ?`
    )
    .get(slug) as
    | {
        id: string;
        public_slug: string;
        status: string;
        access_mode: string;
        widget_config_json: string;
        assistant_name: string;
        assistant_description: string;
      }
    | undefined;

  if (!dep || dep.status !== "active") {
    return NextResponse.json(
      { error: "This assistant deployment is paused, revoked, or unavailable." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    deployment: {
      slug: dep.public_slug,
      accessMode: dep.access_mode,
      assistantName: dep.assistant_name,
      assistantDescription: dep.assistant_description,
      widgetConfig: JSON.parse(dep.widget_config_json || "{}"),
    },
  });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const ip = req.headers.get("x-forwarded-for") ?? "public";
    const rl = checkRateLimit(`pubchat:${slug}:${ip}`, 25, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Please wait before sending more messages." },
        { status: 429 }
      );
    }

    const db = getDb();
    const dep = db
      .prepare("SELECT * FROM deployments WHERE public_slug = ?")
      .get(slug) as DeploymentRecord | undefined;

    if (!dep || dep.status !== "active") {
      return NextResponse.json(
        { error: "This assistant deployment is inactive or revoked." },
        { status: 404 }
      );
    }

    const allowedDomains = JSON.parse(dep.allowed_domains_json || "[]") as string[];
    const originHeader = req.headers.get("origin") || req.headers.get("referer");
    // Always allow same-origin host or explicitly allowlisted domains
    const hostHeader = req.headers.get("host");
    const isSameHost = originHeader && hostHeader && originHeader.includes(hostHeader);
    if (!isSameHost && !isOriginAllowed(allowedDomains, originHeader)) {
      return NextResponse.json(
        { error: "Domain not authorised for this assistant deployment." },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      message?: string;
      history?: ChatTurn[];
      accessToken?: string;
      conversationId?: string;
    };

    if (dep.access_mode === "private_token") {
      const provided = body.accessToken || req.headers.get("x-arc-deployment-token") || "";
      const expected = dep.encrypted_access_token
        ? decryptSecret(dep.encrypted_access_token)
        : "";
      if (!expected || provided !== expected) {
        return NextResponse.json(
          { error: "Valid deployment access token required." },
          { status: 401 }
        );
      }
    }

    // Enforce daily message limit on deployment
    const todayCount = (
      db
        .prepare(
          `SELECT COUNT(*) as cnt FROM usage_events
           WHERE workspace_id = ? AND event_type = 'public_deployment_chat'
             AND json_extract(metadata_json, '$.deployment_id') = ?
             AND created_at >= datetime('now', 'start of day')`
        )
        .get(dep.workspace_id, dep.id) as { cnt: number }
    ).cnt;

    if (todayCount >= dep.daily_message_limit) {
      return NextResponse.json(
        { error: "Daily message limit reached for this public assistant." },
        { status: 429 }
      );
    }

    const userMessage = (body.message ?? "").trim();
    if (!userMessage) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 });
    }

    const assistant = db
      .prepare("SELECT * FROM assistants WHERE id = ? AND workspace_id = ?")
      .get(dep.assistant_id, dep.workspace_id) as AssistantRecord | undefined;

    if (!assistant) {
      return NextResponse.json({ error: "Assistant unavailable." }, { status: 404 });
    }

    const convId = body.conversationId || generateId();
    const existingConv = db.prepare("SELECT id FROM conversations WHERE id = ?").get(convId);
    if (!existingConv) {
      db.prepare(
        `INSERT INTO conversations (id, workspace_id, assistant_id, deployment_id, title, source)
         VALUES (?, ?, ?, ?, ?, 'share_link')`
      ).run(convId, dep.workspace_id, assistant.id, dep.id, userMessage.slice(0, 50));
    }

    const result = await runAssistantTurn({
      workspaceId: dep.workspace_id,
      assistant,
      history: (body.history ?? []).slice(-10),
      userMessage,
      eventType: "public_deployment_chat",
    });

    // Tag usage event with deployment_id for daily quota tracking
    db.prepare(
      `UPDATE usage_events
       SET metadata_json = ?
       WHERE id = (
         SELECT id FROM usage_events WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 1
       )`
    ).run(JSON.stringify({ assistant_id: assistant.id, deployment_id: dep.id }), dep.workspace_id);

    return NextResponse.json({
      conversationId: convId,
      reply: result.text,
      citations: result.citations,
      latencyMs: result.latencyMs,
    });
  } catch (err) {
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status: 400 });
  }
}

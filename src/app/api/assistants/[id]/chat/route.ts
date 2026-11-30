import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import type { AssistantRecord } from "@/lib/db/types";
import { generateId } from "@/lib/security/crypto";
import { sanitizeErrorMessage } from "@/lib/security/validation";
import { runAssistantTurn } from "@/lib/ai/assistant-runner";
import type { ChatTurn } from "@/lib/ai/providers";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext();
    const { id } = await context.params;
    const body = (await req.json()) as {
      message?: string;
      conversationId?: string | null;
      history?: ChatTurn[];
    };

    const userMessage = (body.message ?? "").trim();
    if (!userMessage) {
      return NextResponse.json({ error: "Message cannot be empty." }, { status: 400 });
    }

    const db = getDb();
    const assistant = db
      .prepare("SELECT * FROM assistants WHERE id = ? AND workspace_id = ?")
      .get(id, ctx.workspace.id) as AssistantRecord | undefined;

    if (!assistant) {
      return NextResponse.json({ error: "Assistant not found." }, { status: 404 });
    }

    let conversationId = body.conversationId ?? null;
    if (!conversationId) {
      conversationId = generateId();
      db.prepare(
        `INSERT INTO conversations (id, workspace_id, assistant_id, title, source, created_by)
         VALUES (?, ?, ?, ?, 'builder_preview', ?)`
      ).run(conversationId, ctx.workspace.id, assistant.id, userMessage.slice(0, 60), ctx.user.id);
    }

    db.prepare(
      `INSERT INTO messages (id, workspace_id, conversation_id, role, content)
       VALUES (?, ?, ?, 'user', ?)`
    ).run(generateId(), ctx.workspace.id, conversationId, userMessage);

    const result = await runAssistantTurn({
      workspaceId: ctx.workspace.id,
      assistant,
      history: (body.history ?? []).slice(-12),
      userMessage,
      eventType: "builder_preview",
    });

    db.prepare(
      `INSERT INTO messages (id, workspace_id, conversation_id, role, content, citations_json, latency_ms, input_tokens, output_tokens)
       VALUES (?, ?, ?, 'assistant', ?, ?, ?, ?, ?)`
    ).run(
      generateId(),
      ctx.workspace.id,
      conversationId,
      result.text,
      JSON.stringify(result.citations),
      result.latencyMs,
      result.inputTokens,
      result.outputTokens
    );

    return NextResponse.json({
      conversationId,
      reply: result.text,
      citations: result.citations,
      latencyMs: result.latencyMs,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      estimatedCostUsd: result.estimatedCostUsd,
    });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 400;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

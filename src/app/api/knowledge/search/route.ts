import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import type { ProviderConnectionRecord, ProviderType } from "@/lib/db/types";
import { decryptSecret } from "@/lib/security/crypto";
import { sanitizeErrorMessage } from "@/lib/security/validation";
import { retrieveKnowledgeChunks } from "@/lib/knowledge/chunker";
import { generateProviderEmbedding } from "@/lib/ai/providers";

export async function POST(req: Request) {
  try {
    const ctx = await requireAuthContext();
    const body = (await req.json()) as { knowledgeBaseId?: string; query?: string; topK?: number };
    const kbId = (body.knowledgeBaseId ?? "").trim();
    const query = (body.query ?? "").trim();

    if (!kbId || !query) {
      return NextResponse.json(
        { error: "Select a Knowledge Base and enter a search query." },
        { status: 400 }
      );
    }

    const db = getDb();
    const embConn = db
      .prepare(
        `SELECT * FROM provider_connections
         WHERE workspace_id = ? AND provider IN ('gemini', 'openai') AND status = 'connected'
         ORDER BY updated_at DESC LIMIT 1`
      )
      .get(ctx.workspace.id) as ProviderConnectionRecord | undefined;

    let queryEmbedding: number[] | null = null;
    if (embConn) {
      const emb = await generateProviderEmbedding({
        provider: embConn.provider as ProviderType,
        apiKey: decryptSecret(embConn.encrypted_api_key),
        text: query,
      });
      queryEmbedding = emb?.embedding ?? null;
    }

    const chunks = retrieveKnowledgeChunks({
      workspaceId: ctx.workspace.id,
      knowledgeBaseId: kbId,
      query,
      queryEmbedding,
      topK: Math.min(Math.max(body.topK ?? 5, 1), 10),
    });

    return NextResponse.json({ chunks });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import { generateId } from "@/lib/security/crypto";
import { sanitizeErrorMessage } from "@/lib/security/validation";

export async function GET() {
  try {
    const ctx = await requireAuthContext();
    const db = getDb();
    const knowledgeBases = db
      .prepare(
        `SELECT kb.*,
                (SELECT COUNT(*) FROM knowledge_files kf WHERE kf.knowledge_base_id = kb.id) as file_count,
                (SELECT COUNT(*) FROM document_chunks dc WHERE dc.knowledge_base_id = kb.id) as chunk_count
         FROM knowledge_bases kb
         WHERE kb.workspace_id = ?
         ORDER BY kb.updated_at DESC`
      )
      .all(ctx.workspace.id);

    const files = db
      .prepare(
        `SELECT kf.*, kb.name as knowledge_base_name
         FROM knowledge_files kf
         JOIN knowledge_bases kb ON kb.id = kf.knowledge_base_id
         WHERE kf.workspace_id = ?
         ORDER BY kf.created_at DESC`
      )
      .all(ctx.workspace.id);

    return NextResponse.json({ knowledgeBases, files });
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
      chunkSize?: number;
      chunkOverlap?: number;
    };
    const name = (body.name ?? "").trim();
    if (name.length < 2 || name.length > 80) {
      return NextResponse.json(
        { error: "Knowledge base name must be 2-80 characters." },
        { status: 400 }
      );
    }

    const db = getDb();
    const id = generateId();
    db.prepare(
      `INSERT INTO knowledge_bases (id, workspace_id, name, description, chunk_size, chunk_overlap)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      ctx.workspace.id,
      name,
      (body.description ?? "").trim(),
      Math.min(Math.max(body.chunkSize ?? 750, 200), 2000),
      Math.min(Math.max(body.chunkOverlap ?? 120, 0), 400)
    );

    writeAuditLog({
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      action: "knowledge_base.created",
      resourceType: "knowledge_base",
      resourceId: id,
      details: { name },
    });

    const kb = db.prepare("SELECT * FROM knowledge_bases WHERE id = ?").get(id);
    return NextResponse.json({ knowledgeBase: kb }, { status: 201 });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

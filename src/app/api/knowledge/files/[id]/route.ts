import fs from "node:fs";
import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import type { KnowledgeBaseRecord, KnowledgeFileRecord } from "@/lib/db/types";
import { generateId } from "@/lib/security/crypto";
import { sanitizeErrorMessage } from "@/lib/security/validation";
import { chunkDocumentText, extractTextFromUploadedFile } from "@/lib/knowledge/chunker";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer", "member"]);
    const { id } = await context.params;
    const db = getDb();
    const fileRow = db
      .prepare("SELECT * FROM knowledge_files WHERE id = ? AND workspace_id = ?")
      .get(id, ctx.workspace.id) as KnowledgeFileRecord | undefined;

    if (!fileRow) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }
    if (!fs.existsSync(fileRow.storage_path)) {
      return NextResponse.json(
        { error: "Stored file bytes are missing on disk; please re-upload." },
        { status: 404 }
      );
    }

    const kb = db
      .prepare("SELECT * FROM knowledge_bases WHERE id = ?")
      .get(fileRow.knowledge_base_id) as unknown as KnowledgeBaseRecord | undefined;

    const buffer = fs.readFileSync(fileRow.storage_path);
    const extracted = await extractTextFromUploadedFile(buffer, fileRow.file_type);
    const chunks = chunkDocumentText(extracted.text, kb?.chunk_size ?? 750, kb?.chunk_overlap ?? 120);

    db.prepare("DELETE FROM document_chunks WHERE knowledge_file_id = ?").run(fileRow.id);
    const insertChunk = db.prepare(
      `INSERT INTO document_chunks (id, workspace_id, knowledge_base_id, knowledge_file_id, chunk_index, content, token_estimate, metadata_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    chunks.forEach((chunk, idx) => {
      insertChunk.run(
        generateId(),
        ctx.workspace.id,
        fileRow.knowledge_base_id,
        fileRow.id,
        idx,
        chunk,
        Math.ceil(chunk.length / 4),
        JSON.stringify({ file_name: fileRow.file_name, chunk_index: idx })
      );
    });

    db.prepare(
      `UPDATE knowledge_files
       SET status = 'ready', chunk_count = ?, char_count = ?, error_message = NULL, updated_at = datetime('now')
       WHERE id = ?`
    ).run(chunks.length, extracted.text.length, fileRow.id);

    return NextResponse.json({ ok: true, chunkCount: chunks.length });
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
    const ctx = await requireAuthContext(["owner", "admin", "developer", "member"]);
    const { id } = await context.params;
    const db = getDb();
    const fileRow = db
      .prepare("SELECT * FROM knowledge_files WHERE id = ? AND workspace_id = ?")
      .get(id, ctx.workspace.id) as KnowledgeFileRecord | undefined;

    if (!fileRow) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }

    db.prepare("DELETE FROM knowledge_files WHERE id = ? AND workspace_id = ?").run(
      id,
      ctx.workspace.id
    );

    if (fileRow.storage_path && fs.existsSync(fileRow.storage_path)) {
      fs.unlinkSync(fileRow.storage_path);
    }

    writeAuditLog({
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      action: "knowledge_file.deleted",
      resourceType: "knowledge_file",
      resourceId: id,
      details: { fileName: fileRow.file_name },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

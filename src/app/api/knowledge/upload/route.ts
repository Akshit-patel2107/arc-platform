import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getArcDataDir, getDb, writeAuditLog } from "@/lib/db/sqlite";
import type { KnowledgeBaseRecord, ProviderConnectionRecord, ProviderType } from "@/lib/db/types";
import { decryptSecret, generateId } from "@/lib/security/crypto";
import { sanitizeErrorMessage } from "@/lib/security/validation";
import {
  chunkDocumentText,
  extractTextFromUploadedFile,
  MAX_KNOWLEDGE_FILE_BYTES,
} from "@/lib/knowledge/chunker";
import { generateProviderEmbedding } from "@/lib/ai/providers";

const ALLOWED_EXTENSIONS = new Set(["pdf", "txt", "docx", "csv"]);

export async function POST(req: Request) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer", "member"]);
    const formData = await req.formData();
    const file = formData.get("file");
    const knowledgeBaseId = String(formData.get("knowledgeBaseId") ?? "").trim();

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Please attach a file to upload." }, { status: 400 });
    }
    if (!knowledgeBaseId) {
      return NextResponse.json({ error: "Please select a Knowledge Base." }, { status: 400 });
    }

    const db = getDb();
    const kb = db
      .prepare("SELECT * FROM knowledge_bases WHERE id = ? AND workspace_id = ?")
      .get(knowledgeBaseId, ctx.workspace.id) as KnowledgeBaseRecord | undefined;

    if (!kb) {
      return NextResponse.json({ error: "Knowledge Base not found." }, { status: 404 });
    }

    const safeName = path.basename(file.name).replace(/[^a-zA-Z0-9._\- ]/g, "_");
    const ext = path.extname(safeName).toLowerCase().replace(".", "");
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        { error: "Unsupported file format. Upload PDF, TXT, DOCX, or CSV files." },
        { status: 400 }
      );
    }

    if (file.size > MAX_KNOWLEDGE_FILE_BYTES) {
      return NextResponse.json(
        { error: "File exceeds the 10 MB maximum upload limit." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const fileId = generateId();
    const uploadDir = path.join(getArcDataDir(), "uploads", ctx.workspace.id);
    fs.mkdirSync(uploadDir, { recursive: true });
    const storagePath = path.join(uploadDir, `${fileId}-${safeName}`);
    fs.writeFileSync(storagePath, buffer);

    db.prepare(
      `INSERT INTO knowledge_files (id, workspace_id, knowledge_base_id, file_name, file_type, file_size_bytes, storage_path, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'processing')`
    ).run(fileId, ctx.workspace.id, kb.id, safeName, ext, buffer.byteLength, storagePath);

    try {
      const extracted = await extractTextFromUploadedFile(
        buffer,
        ext as "pdf" | "txt" | "docx" | "csv"
      );
      const chunks = chunkDocumentText(extracted.text, kb.chunk_size, kb.chunk_overlap);

      if (chunks.length === 0) {
        throw new Error("Document yielded zero text chunks after extraction.");
      }

      // Check if workspace has a Gemini or OpenAI key for optional vector embeddings
      const embConn = db
        .prepare(
          `SELECT * FROM provider_connections
           WHERE workspace_id = ? AND provider IN ('gemini', 'openai') AND status = 'connected'
           ORDER BY updated_at DESC LIMIT 1`
        )
        .get(ctx.workspace.id) as ProviderConnectionRecord | undefined;

      let embeddingMode = "lexical_bm25";
      let embeddingModel = "arc-lexical-v1";
      let apiKey: string | null = null;
      if (embConn) {
        apiKey = decryptSecret(embConn.encrypted_api_key);
      }

      const insertChunk = db.prepare(
        `INSERT INTO document_chunks (id, workspace_id, knowledge_base_id, knowledge_file_id, chunk_index, content, token_estimate, embedding_json, metadata_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      for (let i = 0; i < chunks.length; i++) {
        let vecJson: string | null = null;
        if (embConn && apiKey && i < 20) {
          const emb = await generateProviderEmbedding({
            provider: embConn.provider as ProviderType,
            apiKey,
            text: chunks[i],
          });
          if (emb) {
            vecJson = JSON.stringify(emb.embedding);
            embeddingMode = `${embConn.provider}_vector`;
            embeddingModel = emb.model;
          }
        }
        insertChunk.run(
          generateId(),
          ctx.workspace.id,
          kb.id,
          fileId,
          i,
          chunks[i],
          Math.ceil(chunks[i].length / 4),
          vecJson,
          JSON.stringify({ file_name: safeName, chunk_index: i })
        );
      }

      db.prepare(
        `UPDATE knowledge_files
         SET status = 'ready', chunk_count = ?, char_count = ?, metadata_json = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        chunks.length,
        extracted.text.length,
        JSON.stringify({ ...extracted.metadata, indexed_mode: embeddingMode }),
        fileId
      );

      db.prepare(
        `UPDATE knowledge_bases
         SET embedding_provider = ?, embedding_model = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(embeddingMode, embeddingModel, kb.id);

      writeAuditLog({
        workspaceId: ctx.workspace.id,
        userId: ctx.user.id,
        action: "knowledge_file.processed",
        resourceType: "knowledge_file",
        resourceId: fileId,
        details: { fileName: safeName, chunks: chunks.length, embeddingMode },
      });

      const fileRecord = db.prepare("SELECT * FROM knowledge_files WHERE id = ?").get(fileId);
      return NextResponse.json({ file: fileRecord }, { status: 201 });
    } catch (procErr) {
      const msg = sanitizeErrorMessage(procErr);
      db.prepare(
        `UPDATE knowledge_files SET status = 'error', error_message = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(msg, fileId);
      return NextResponse.json({ error: msg, fileId }, { status: 422 });
    }
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

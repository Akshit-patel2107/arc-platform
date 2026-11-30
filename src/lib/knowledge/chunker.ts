import mammoth from "mammoth";
import { extractText } from "unpdf";
import { getDb } from "../db/sqlite.ts";
import type { DocumentChunkRecord } from "../db/types.ts";

export const MAX_KNOWLEDGE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export function chunkDocumentText(
  rawText: string,
  chunkSize = 750,
  overlap = 120
): string[] {
  const cleaned = rawText
    .replace(/\r\n/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!cleaned) return [];
  if (cleaned.length <= chunkSize) return [cleaned];

  const chunks: string[] = [];
  let cursor = 0;
  const safeOverlap = Math.min(overlap, Math.floor(chunkSize / 2));

  while (cursor < cleaned.length) {
    let end = Math.min(cursor + chunkSize, cleaned.length);
    if (end < cleaned.length) {
      const breakSlice = cleaned.slice(cursor, end);
      const lastParagraph = breakSlice.lastIndexOf("\n\n");
      const lastSentence = Math.max(
        breakSlice.lastIndexOf(". "),
        breakSlice.lastIndexOf("? "),
        breakSlice.lastIndexOf("! ")
      );
      const lastSpace = breakSlice.lastIndexOf(" ");

      if (lastParagraph > chunkSize * 0.45) {
        end = cursor + lastParagraph;
      } else if (lastSentence > chunkSize * 0.45) {
        end = cursor + lastSentence + 1;
      } else if (lastSpace > chunkSize * 0.5) {
        end = cursor + lastSpace;
      }
    }

    const segment = cleaned.slice(cursor, end).trim();
    if (segment) chunks.push(segment);

    if (end >= cleaned.length) break;
    cursor = Math.max(cursor + 1, end - safeOverlap);
  }

  return chunks;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export async function extractTextFromUploadedFile(
  buffer: Buffer,
  fileType: "pdf" | "txt" | "docx" | "csv"
): Promise<{ text: string; metadata: Record<string, unknown> }> {
  if (buffer.byteLength === 0) {
    throw new Error("Uploaded file is empty.");
  }
  if (buffer.byteLength > MAX_KNOWLEDGE_FILE_BYTES) {
    throw new Error("File exceeds the 10 MB safety limit.");
  }

  if (fileType === "txt") {
    const text = buffer.toString("utf8").trim();
    if (!text) throw new Error("Text file contains no readable text.");
    return { text, metadata: { format: "plain_text" } };
  }

  if (fileType === "csv") {
    const raw = buffer.toString("utf8").replace(/\r\n/g, "\n").trim();
    const lines = raw.split("\n").filter((l) => l.trim().length > 0);
    if (lines.length === 0) throw new Error("CSV file contains no rows.");
    const headers = parseCsvLine(lines[0]);
    const formattedRows = lines.slice(1).map((line, index) => {
      const cells = parseCsvLine(line);
      const pairs = headers.map((h, i) => `${h || `col_${i + 1}`}: ${cells[i] ?? ""}`);
      return `Row ${index + 1}: ${pairs.join(" | ")}`;
    });
    const text = formattedRows.length > 0 ? formattedRows.join("\n") : headers.join(" | ");
    return {
      text,
      metadata: { format: "csv", rowCount: Math.max(0, lines.length - 1), columns: headers },
    };
  }

  if (fileType === "docx") {
    const result = await mammoth.extractRawText({ buffer });
    const text = result.value.trim();
    if (!text) {
      throw new Error("DOCX file did not contain extractable text.");
    }
    return {
      text,
      metadata: { format: "docx", warnings: result.messages.length },
    };
  }

  if (fileType === "pdf") {
    const pdfResult = await extractText(new Uint8Array(buffer), { mergePages: true });
    const extracted = Array.isArray(pdfResult.text)
      ? pdfResult.text.join("\n\n").trim()
      : String(pdfResult.text ?? "").trim();
    if (!extracted) {
      throw new Error(
        "PDF did not yield extractable text (it may be a scanned image without OCR)."
      );
    }
    return {
      text: extracted,
      metadata: { format: "pdf", totalPages: pdfResult.totalPages },
    };
  }

  throw new Error(`Unsupported file type: ${fileType}`);
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export interface RetrievedChunk {
  chunkId: string;
  fileId: string;
  fileName: string;
  chunkIndex: number;
  content: string;
  score: number;
  retrievalMode: "vector_cosine" | "lexical_bm25";
}

export function retrieveKnowledgeChunks(params: {
  workspaceId: string;
  knowledgeBaseId: string;
  query: string;
  queryEmbedding?: number[] | null;
  topK?: number;
}): RetrievedChunk[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT dc.*, kf.file_name
       FROM document_chunks dc
       JOIN knowledge_files kf ON kf.id = dc.knowledge_file_id
       WHERE dc.workspace_id = ?
         AND dc.knowledge_base_id = ?
         AND kf.status = 'ready'`
    )
    .all(params.workspaceId, params.knowledgeBaseId) as unknown as Array<
    DocumentChunkRecord & { file_name: string }
  >;

  if (rows.length === 0) return [];

  const queryTokens = tokenize(params.query);
  const querySet = new Set(queryTokens);

  const scored: RetrievedChunk[] = rows.map((row) => {
    let vectorScore = 0;
    let usedVector = false;

    if (params.queryEmbedding && row.embedding_json) {
      try {
        const vec = JSON.parse(row.embedding_json) as number[];
        vectorScore = cosineSimilarity(params.queryEmbedding, vec);
        usedVector = true;
      } catch {
        usedVector = false;
      }
    }

    const docTokens = tokenize(row.content);
    const docFreq = new Map<string, number>();
    for (const t of docTokens) {
      docFreq.set(t, (docFreq.get(t) ?? 0) + 1);
    }

    let overlapScore = 0;
    for (const qt of querySet) {
      const tf = docFreq.get(qt) ?? 0;
      if (tf > 0) {
        overlapScore += 1 + Math.log(1 + tf);
      }
    }
    const normalizedLexical =
      querySet.size > 0 ? Math.min(1, overlapScore / (querySet.size * 1.8)) : 0;

    // Exact phrase boost
    const phraseBoost =
      params.query.trim().length > 4 &&
      row.content.toLowerCase().includes(params.query.trim().toLowerCase())
        ? 0.25
        : 0;

    const finalScore = usedVector
      ? Math.min(1, vectorScore * 0.72 + normalizedLexical * 0.28 + phraseBoost)
      : Math.min(1, normalizedLexical + phraseBoost);

    return {
      chunkId: row.id,
      fileId: row.knowledge_file_id,
      fileName: row.file_name,
      chunkIndex: row.chunk_index,
      content: row.content,
      score: Number(finalScore.toFixed(4)),
      retrievalMode: usedVector ? "vector_cosine" : "lexical_bm25",
    };
  });

  return scored
    .filter((item) => item.score > 0.05)
    .sort((a, b) => b.score - a.score)
    .slice(0, params.topK ?? 5);
}

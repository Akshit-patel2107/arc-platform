"use client";

import React, { useEffect, useState } from "react";
import {
  BookOpen,
  FileText,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";

interface KnowledgeBase {
  id: string;
  name: string;
  description: string;
  embedding_provider: string;
  embedding_model: string;
  file_count: number;
  chunk_count: number;
}

interface KnowledgeFile {
  id: string;
  knowledge_base_id: string;
  knowledge_base_name: string;
  file_name: string;
  file_type: string;
  file_size_bytes: number;
  status: string;
  chunk_count: number;
  char_count: number;
  error_message: string | null;
  created_at: string;
}

interface SearchHit {
  chunkId: string;
  fileName: string;
  chunkIndex: number;
  content: string;
  score: number;
  retrievalMode: string;
}

export default function KnowledgeStudioPage() {
  const [kbs, setKbs] = useState<KnowledgeBase[]>([]);
  const [files, setFiles] = useState<KnowledgeFile[]>([]);
  const [kbName, setKbName] = useState("");
  const [kbDesc, setKbDesc] = useState("");
  const [selectedKbId, setSelectedKbId] = useState("");
  const [selectedFileId, setSelectedFileId] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    const res = await fetch("/api/knowledge");
    const data = await res.json();
    const list: KnowledgeBase[] = data.knowledgeBases ?? [];
    const fList: KnowledgeFile[] = data.files ?? [];
    setKbs(list);
    setFiles(fList);
    if (!selectedKbId && list.length > 0) setSelectedKbId(list[0].id);
    if (!selectedFileId && fList.length > 0) setSelectedFileId(fList[0].id);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createKb(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    const res = await fetch("/api/knowledge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: kbName, description: kbDesc }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to create Knowledge Base.");
      return;
    }
    setKbName("");
    setKbDesc("");
    setSelectedKbId(data.knowledgeBase.id);
    setNotice("Knowledge Base created.");
    load();
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadFile || !selectedKbId) {
      setError("Select a Knowledge Base and choose a PDF, TXT, DOCX, or CSV file.");
      return;
    }
    setUploading(true);
    setError("");
    setNotice("");
    try {
      const form = new FormData();
      form.append("file", uploadFile);
      form.append("knowledgeBaseId", selectedKbId);
      const res = await fetch("/api/knowledge/upload", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Document processing failed.");
      } else {
        setNotice(
          `Processed '${data.file.file_name}' into ${data.file.chunk_count} retrievable chunks.`
        );
        setUploadFile(null);
        setSelectedFileId(data.file.id);
      }
      load();
    } catch {
      setError("Network error uploading file.");
    } finally {
      setUploading(false);
    }
  }

  async function reprocessFile(id: string) {
    setError("");
    setNotice("");
    const res = await fetch(`/api/knowledge/files/${id}`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) setError(data.error || "Reprocessing failed.");
    else setNotice(`Reprocessed into ${data.chunkCount} chunks.`);
    load();
  }

  async function deleteFile(id: string) {
    await fetch(`/api/knowledge/files/${id}`, { method: "DELETE" });
    load();
  }

  async function runRetrievalTest(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedKbId || !query.trim()) return;
    setSearching(true);
    setError("");
    try {
      const res = await fetch("/api/knowledge/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ knowledgeBaseId: selectedKbId, query }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Search failed.");
      else setHits(data.chunks ?? []);
    } finally {
      setSearching(false);
    }
  }

  const activeFile = files.find((f) => f.id === selectedFileId) ?? files[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-medium text-[var(--arc-accent-lavender)]">
            Research &amp; Knowledge Studio
          </span>
          <h1 className="mt-1 text-2xl font-medium tracking-tight text-[var(--arc-text-primary)]">
            Document Intelligence &amp; Grounding
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLeftOpen((v) => !v)}
            className="arc-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs"
          >
            {leftOpen ? <PanelLeftClose className="h-3.5 w-3.5" /> : <PanelLeftOpen className="h-3.5 w-3.5" />}
            Sources
          </button>
          <button
            type="button"
            onClick={() => setRightOpen((v) => !v)}
            className="arc-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs"
          >
            {rightOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
            Ingest
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-[rgba(216,165,184,0.35)] bg-[rgba(216,165,184,0.1)] px-4 py-3 text-xs text-[var(--arc-accent-rose)]">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-2xl border border-[rgba(167,182,160,0.35)] bg-[rgba(167,182,160,0.1)] px-4 py-3 text-xs text-[var(--arc-accent-sage)]">
          {notice}
        </div>
      )}

      {/* SPLIT 3-PANE RESEARCH WORKSPACE */}
      <div className="grid gap-5 lg:grid-cols-12">
        {leftOpen && (
          <aside className="arc-glass-2 rounded-[24px] p-5 lg:col-span-3 space-y-5">
            <div>
              <div className="mb-2 text-xs font-medium text-[var(--arc-text-muted)]">
                Knowledge Bases ({kbs.length})
              </div>
              <div className="space-y-1.5">
                {kbs.map((kb) => (
                  <button
                    key={kb.id}
                    type="button"
                    onClick={() => setSelectedKbId(kb.id)}
                    className={`w-full rounded-xl px-3 py-2 text-left text-xs transition ${
                      kb.id === selectedKbId
                        ? "bg-[var(--arc-accent-ivory)] text-[#242321]"
                        : "text-[var(--arc-text-secondary)] hover:bg-[rgba(232,226,220,0.06)] hover:text-[var(--arc-text-primary)]"
                    }`}
                  >
                    <div className="truncate font-medium">{kb.name}</div>
                    <div className="mt-0.5 text-[11px] opacity-75">
                      {kb.file_count} files · {kb.chunk_count} chunks
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[var(--arc-border-soft)] pt-4">
              <div className="mb-2 text-xs font-medium text-[var(--arc-text-muted)]">
                Indexed Sources ({files.length})
              </div>
              {files.length === 0 ? (
                <p className="text-xs text-[var(--arc-text-muted)]">No files uploaded yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {files.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSelectedFileId(f.id)}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                        activeFile?.id === f.id
                          ? "bg-[rgba(232,226,220,0.12)] text-[var(--arc-text-primary)]"
                          : "text-[var(--arc-text-secondary)] hover:bg-[rgba(232,226,220,0.06)]"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--arc-accent-lavender)]" />
                        <span className="truncate">{f.file_name}</span>
                      </span>
                      <span className="ml-2 shrink-0 font-mono text-[10px] uppercase text-[var(--arc-text-muted)]">
                        {f.file_type}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}

        <section
          className={`arc-glass-workspace space-y-6 p-6 ${
            leftOpen && rightOpen
              ? "lg:col-span-6"
              : leftOpen || rightOpen
              ? "lg:col-span-9"
              : "lg:col-span-12"
          }`}
        >
          <div>
            <h2 className="flex items-center gap-2 text-base font-medium text-[var(--arc-text-primary)]">
              <Search className="h-4 w-4 text-[var(--arc-accent-champagne)]" /> Retrieval Inspector
            </h2>
            <p className="mt-1 text-xs text-[var(--arc-text-secondary)]">
              Query your active Knowledge Base to inspect exact retrieved document excerpts and
              similarity scores.
            </p>

            <form onSubmit={runRetrievalTest} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ask a research question (e.g. AES-256-GCM)..."
                className="arc-input flex-1 px-4 py-2.5 text-sm"
              />
              <button type="submit" disabled={searching} className="arc-btn-primary px-5 py-2.5 text-xs">
                {searching ? "Searching..." : "Retrieve Chunks"}
              </button>
            </form>
          </div>

          {hits.length > 0 && (
            <div className="space-y-3">
              {hits.map((h) => (
                <div key={h.chunkId} className="arc-glass-1 rounded-2xl p-4 text-xs">
                  <div className="mb-1.5 flex items-center justify-between font-mono text-[11px]">
                    <span className="text-[var(--arc-accent-lavender)]">
                      {h.fileName} — chunk #{h.chunkIndex + 1}
                    </span>
                    <span className="text-[var(--arc-accent-sage)]">
                      score {h.score} ({h.retrievalMode})
                    </span>
                  </div>
                  <p className="leading-relaxed text-[var(--arc-text-primary)]">{h.content}</p>
                </div>
              ))}
            </div>
          )}

          {activeFile && (
            <div className="arc-glass-1 rounded-2xl p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[var(--arc-text-primary)]">
                      {activeFile.file_name}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] ${
                        activeFile.status === "ready"
                          ? "bg-[rgba(167,182,160,0.16)] text-[var(--arc-accent-sage)]"
                          : "bg-[rgba(216,165,184,0.16)] text-[var(--arc-accent-rose)]"
                      }`}
                    >
                      {activeFile.status}
                    </span>
                  </div>
                  <div className="mt-1 text-[var(--arc-text-muted)]">
                    {activeFile.chunk_count} chunks · {activeFile.char_count.toLocaleString()}{" "}
                    characters · {(activeFile.file_size_bytes / 1024).toFixed(1)} KB
                  </div>
                  {activeFile.error_message && (
                    <div className="mt-1 text-[var(--arc-accent-rose)]">{activeFile.error_message}</div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => reprocessFile(activeFile.id)}
                    className="arc-btn-secondary inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Reprocess
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteFile(activeFile.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[rgba(216,165,184,0.3)] px-3 py-1.5 text-xs text-[var(--arc-accent-rose)] hover:bg-[rgba(216,165,184,0.1)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {rightOpen && (
          <aside className="arc-glass-2 rounded-[24px] p-5 lg:col-span-3 space-y-6">
            <form onSubmit={handleUpload} className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-medium text-[var(--arc-text-primary)]">
                <Upload className="h-4 w-4 text-[var(--arc-accent-peach)]" /> Upload Source
              </h2>
              <select
                value={selectedKbId}
                onChange={(e) => setSelectedKbId(e.target.value)}
                className="arc-input w-full px-3 py-2 text-xs"
              >
                <option value="">Select Knowledge Base...</option>
                {kbs.map((kb) => (
                  <option key={kb.id} value={kb.id}>
                    {kb.name}
                  </option>
                ))}
              </select>
              <input
                type="file"
                accept=".pdf,.txt,.docx,.csv"
                onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                className="block w-full rounded-xl border border-dashed border-[var(--arc-border)] bg-[rgba(36,35,33,0.55)] p-2.5 text-[11px] text-[var(--arc-text-secondary)]"
              />
              <button
                type="submit"
                disabled={uploading}
                className="arc-btn-primary w-full py-2 text-xs"
              >
                {uploading ? "Processing..." : "Extract & Index"}
              </button>
            </form>

            <form onSubmit={createKb} className="space-y-3 border-t border-[var(--arc-border-soft)] pt-5">
              <h2 className="flex items-center gap-2 text-sm font-medium text-[var(--arc-text-primary)]">
                <BookOpen className="h-4 w-4 text-[var(--arc-accent-lavender)]" /> New Collection
              </h2>
              <input
                type="text"
                required
                value={kbName}
                onChange={(e) => setKbName(e.target.value)}
                placeholder="Collection name..."
                className="arc-input w-full px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={kbDesc}
                onChange={(e) => setKbDesc(e.target.value)}
                placeholder="Optional description..."
                className="arc-input w-full px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="arc-btn-secondary inline-flex w-full items-center justify-center gap-1.5 py-2 text-xs font-medium"
              >
                <Plus className="h-3.5 w-3.5" /> Create Collection
              </button>
            </form>
          </aside>
        )}
      </div>
    </div>
  );
}

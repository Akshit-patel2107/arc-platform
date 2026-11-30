"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Archive,
  BookOpen,
  Bot,
  Copy,
  GitBranch,
  Layers,
  Plus,
  Rocket,
  Save,
  Send,
  Settings2,
  Sliders,
  Wrench,
} from "lucide-react";
import { ArcToggle } from "@/components/ui/ArcPrimitives";

interface AssistantItem {
  id: string;
  name: string;
  description: string;
  system_instructions: string;
  provider_connection_id: string | null;
  provider: string;
  model_id: string;
  temperature: number;
  max_tokens: number;
  top_p: number;
  knowledge_base_id: string | null;
  enabled_tools_json: string;
  version: number;
  version_notes: string;
  status: string;
}

interface KBItem {
  id: string;
  name: string;
  file_count: number;
}

interface ConnItem {
  id: string;
  provider: string;
  display_name: string;
  status: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  citations?: Array<{ fileName: string; chunkIndex: number; score: number; excerpt: string }>;
  latencyMs?: number;
}

const MODEL_OPTIONS: Record<string, string[]> = {
  gemini: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
  openai: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"],
  anthropic: ["claude-3-5-haiku-latest", "claude-3-7-sonnet-latest"],
  openai_compatible: ["llama-3.3-70b-versatile", "deepseek-chat"],
};

export default function AIBuilderPage() {
  const [assistants, setAssistants] = useState<AssistantItem[]>([]);
  const [kbs, setKbs] = useState<KBItem[]>([]);
  const [connections, setConnections] = useState<ConnItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    "instructions" | "model" | "knowledge" | "tools" | "settings"
  >("instructions");

  const [name, setName] = useState("New Custom Assistant");
  const [description, setDescription] = useState("");
  const [systemInstructions, setSystemInstructions] = useState(
    "You are a helpful, accurate AI assistant. Answer clearly using verified facts."
  );
  const [provider, setProvider] = useState("gemini");
  const [providerConnectionId, setProviderConnectionId] = useState<string>("");
  const [modelId, setModelId] = useState("gemini-2.5-flash");
  const [temperature, setTemperature] = useState(0.4);
  const [maxTokens, setMaxTokens] = useState(1024);
  const [topP, setTopP] = useState(0.95);
  const [knowledgeBaseId, setKnowledgeBaseId] = useState<string>("");
  const [enabledTools, setEnabledTools] = useState<string[]>(["knowledge_citations"]);
  const [versionNotes, setVersionNotes] = useState("Initial configuration");

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState("");

  function loadEditorFromAssistant(a: AssistantItem) {
    setSelectedId(a.id);
    setName(a.name);
    setDescription(a.description);
    setSystemInstructions(a.system_instructions);
    setProvider(a.provider);
    setProviderConnectionId(a.provider_connection_id ?? "");
    setModelId(a.model_id);
    setTemperature(a.temperature);
    setMaxTokens(a.max_tokens);
    setTopP(a.top_p);
    setKnowledgeBaseId(a.knowledge_base_id ?? "");
    try {
      setEnabledTools(JSON.parse(a.enabled_tools_json || "[]"));
    } catch {
      setEnabledTools([]);
    }
    setVersionNotes(a.version_notes);
    setMessages([]);
    setConversationId(null);
    setChatError("");
  }

  async function refreshAll(selectAfter?: string) {
    const [aRes, kRes, pRes] = await Promise.all([
      fetch("/api/assistants"),
      fetch("/api/knowledge"),
      fetch("/api/providers"),
    ]);
    const aData = await aRes.json();
    const kData = await kRes.json();
    const pData = await pRes.json();

    const list: AssistantItem[] = aData.assistants ?? [];
    setAssistants(list);
    setKbs(kData.knowledgeBases ?? []);
    setConnections(pData.connections ?? []);

    if (selectAfter) {
      const found = list.find((x) => x.id === selectAfter);
      if (found) loadEditorFromAssistant(found);
    } else if (!selectedId && list.length > 0) {
      loadEditorFromAssistant(list[0]);
    }
  }

  useEffect(() => {
    refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function startBlankAssistant() {
    setSelectedId(null);
    setName("New Custom Assistant");
    setDescription("");
    setSystemInstructions(
      "You are a helpful, accurate AI assistant. Be concise and honest when information is unavailable."
    );
    setProvider("gemini");
    setProviderConnectionId("");
    setModelId("gemini-2.5-flash");
    setTemperature(0.4);
    setMaxTokens(1024);
    setTopP(0.95);
    setKnowledgeBaseId("");
    setEnabledTools(["knowledge_citations"]);
    setVersionNotes("Initial version");
    setMessages([]);
    setConversationId(null);
    setNotice("");
    setError("");
  }

  async function saveAssistant(action: "save" | "new_version" | "duplicate" | "archive" | "publish") {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (!selectedId) {
        const res = await fetch("/api/assistants", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            description,
            systemInstructions,
            providerConnectionId: providerConnectionId || null,
            provider,
            modelId,
            temperature,
            maxTokens,
            topP,
            knowledgeBaseId: knowledgeBaseId || null,
            enabledTools,
            versionNotes,
          }),
        });
        const data = await res.json();
        if (!res.ok) setError(data.error || "Failed to create assistant.");
        else {
          setNotice("Agent configuration created and saved.");
          await refreshAll(data.assistant.id);
        }
      } else {
        const res = await fetch(`/api/assistants/${selectedId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            name,
            description,
            systemInstructions,
            providerConnectionId: providerConnectionId || null,
            provider,
            modelId,
            temperature,
            maxTokens,
            topP,
            knowledgeBaseId: knowledgeBaseId || null,
            enabledTools,
            versionNotes,
          }),
        });
        const data = await res.json();
        if (!res.ok) setError(data.error || "Failed to update assistant.");
        else {
          setNotice(
            action === "new_version"
              ? `Created version v${data.assistant.version}.`
              : action === "duplicate"
              ? "Agent duplicated."
              : action === "archive"
              ? "Agent archived."
              : action === "publish"
              ? "Agent marked published. Configure link/widget in Deployment Centre."
              : "Configuration saved."
          );
          await refreshAll(data.assistant.id);
        }
      }
    } catch {
      setError("Network error saving configuration.");
    } finally {
      setSaving(false);
    }
  }

  async function sendPreviewMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim()) return;
    if (!selectedId) {
      setChatError("Save your agent first before testing in Live Preview.");
      return;
    }

    const userMsg = chatInput.trim();
    setChatInput("");
    setChatError("");
    const nextHistory = [...messages, { role: "user" as const, content: userMsg }];
    setMessages(nextHistory);
    setSending(true);

    try {
      const res = await fetch(`/api/assistants/${selectedId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMsg,
          conversationId,
          history: messages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      if (!res.ok) setChatError(data.error || "Could not generate response.");
      else {
        setConversationId(data.conversationId);
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: data.reply,
            citations: data.citations,
            latencyMs: data.latencyMs,
          },
        ]);
      }
    } catch {
      setChatError("Network error reaching agent preview.");
    } finally {
      setSending(false);
    }
  }

  const currentAssistant = assistants.find((a) => a.id === selectedId) ?? null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <span className="text-xs font-medium text-[var(--arc-accent-champagne)]">
            Agents &amp; AI Builder
          </span>
          <h1 className="mt-1 text-2xl font-medium tracking-tight text-[var(--arc-text-primary)]">
            Custom Assistant Studio
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={startBlankAssistant}
            className="arc-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" /> New Agent
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => saveAssistant("save")}
            className="arc-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
          >
            <Save className="h-3.5 w-3.5" /> {saving ? "Saving..." : "Save Configuration"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-[rgba(216,165,184,0.35)] bg-[rgba(216,165,184,0.1)] p-3 text-xs text-[var(--arc-accent-rose)]">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-2xl border border-[rgba(167,182,160,0.35)] bg-[rgba(167,182,160,0.1)] p-3 text-xs text-[var(--arc-accent-sage)]">
          {notice}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <aside className="arc-glass-2 rounded-[24px] p-4 lg:col-span-3 space-y-5">
          <div>
            <div className="mb-2 text-xs font-medium text-[var(--arc-text-muted)]">
              Agents ({assistants.length})
            </div>
            <div className="max-h-48 space-y-1.5 overflow-y-auto">
              {assistants.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => loadEditorFromAssistant(a)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                    a.id === selectedId
                      ? "bg-[var(--arc-accent-ivory)] text-[#242321]"
                      : "text-[var(--arc-text-secondary)] hover:bg-[rgba(232,226,220,0.06)] hover:text-[var(--arc-text-primary)]"
                  }`}
                >
                  <span className="truncate font-medium">{a.name}</span>
                  <span className="ml-2 shrink-0 font-mono text-[10px] opacity-75">v{a.version}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-[var(--arc-border-soft)] pt-4">
            <div className="mb-2 text-xs font-medium text-[var(--arc-text-muted)]">
              Configuration
            </div>
            <div className="space-y-1">
              {[
                { id: "instructions", label: "Instructions", icon: Bot },
                { id: "model", label: "Model & Parameters", icon: Sliders },
                { id: "knowledge", label: "Knowledge Base", icon: BookOpen },
                { id: "tools", label: "Tools & Guardrails", icon: Wrench },
                { id: "settings", label: "Versioning & Actions", icon: Settings2 },
              ].map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as typeof activeTab)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                      activeTab === tab.id
                        ? "bg-[rgba(232,226,220,0.12)] text-[var(--arc-text-primary)]"
                        : "text-[var(--arc-text-muted)] hover:bg-[rgba(232,226,220,0.05)] hover:text-[var(--arc-text-primary)]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 text-[var(--arc-accent-champagne)]" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        <section className="arc-glass-workspace p-5 lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--arc-border-soft)] pb-3">
            <div>
              <h2 className="text-sm font-medium text-[var(--arc-text-primary)]">
                {currentAssistant
                  ? `${currentAssistant.name} (v${currentAssistant.version})`
                  : "Unsaved New Agent"}
              </h2>
              <p className="text-[11px] text-[var(--arc-text-muted)]">
                Status: <span className="capitalize">{currentAssistant?.status ?? "draft"}</span>
              </p>
            </div>
            {currentAssistant && (
              <span className="rounded-full border border-[var(--arc-border)] bg-[rgba(36,35,33,0.65)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--arc-accent-lavender)]">
                {provider}:{modelId}
              </span>
            )}
          </div>

          {activeTab === "instructions" && (
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">Agent Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="arc-input w-full px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">Short Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What does this agent help accomplish?"
                  className="arc-input w-full px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">
                  System Instructions (Persona, Rules &amp; Boundaries)
                </label>
                <textarea
                  rows={8}
                  value={systemInstructions}
                  onChange={(e) => setSystemInstructions(e.target.value)}
                  className="arc-input w-full p-3.5 text-sm leading-relaxed"
                />
              </div>
            </div>
          )}

          {activeTab === "model" && (
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">Model Provider</label>
                <select
                  value={provider}
                  onChange={(e) => {
                    const p = e.target.value;
                    setProvider(p);
                    setModelId(MODEL_OPTIONS[p]?.[0] ?? "");
                  }}
                  className="arc-input w-full px-3.5 py-2 text-sm"
                >
                  <option value="gemini">Google Gemini</option>
                  <option value="openai">OpenAI</option>
                  <option value="anthropic">Anthropic Claude</option>
                  <option value="openai_compatible">OpenAI-Compatible</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">
                  Connected API Key (from Integration Hub)
                </label>
                <select
                  value={providerConnectionId}
                  onChange={(e) => setProviderConnectionId(e.target.value)}
                  className="arc-input w-full px-3.5 py-2 text-sm"
                >
                  <option value="">Auto-select active {provider} key</option>
                  {connections
                    .filter((c) => c.provider === provider)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.display_name} ({c.status})
                      </option>
                    ))}
                </select>
                {connections.filter((c) => c.provider === provider).length === 0 && (
                  <p className="mt-1.5 text-xs text-[var(--arc-accent-peach)]">
                    No {provider} key connected yet.{" "}
                    <Link href="/dashboard/integrations" className="underline">
                      Connect one in Integration Hub
                    </Link>
                    .
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">Model ID</label>
                <input
                  type="text"
                  list="arc-model-list"
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value)}
                  className="arc-input w-full px-3.5 py-2 font-mono text-sm"
                />
                <datalist id="arc-model-list">
                  {(MODEL_OPTIONS[provider] ?? []).map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-2 block text-xs text-[var(--arc-text-secondary)]">
                    Temperature ({temperature})
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.1}
                    value={temperature}
                    onChange={(e) => setTemperature(Number(e.target.value))}
                    className="arc-range w-full"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">Max Tokens</label>
                  <input
                    type="number"
                    min={64}
                    max={8192}
                    value={maxTokens}
                    onChange={(e) => setMaxTokens(Number(e.target.value))}
                    className="arc-input w-full px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-xs text-[var(--arc-text-secondary)]">
                    Top-P ({topP})
                  </label>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={topP}
                    onChange={(e) => setTopP(Number(e.target.value))}
                    className="arc-range w-full"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === "knowledge" && (
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">
                  Attached Knowledge Base (RAG)
                </label>
                <select
                  value={knowledgeBaseId}
                  onChange={(e) => setKnowledgeBaseId(e.target.value)}
                  className="arc-input w-full px-3.5 py-2.5 text-sm"
                >
                  <option value="">None (model knowledge only)</option>
                  {kbs.map((kb) => (
                    <option key={kb.id} value={kb.id}>
                      {kb.name} ({kb.file_count} files)
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-xs leading-relaxed text-[var(--arc-text-secondary)]">
                When a Knowledge Base is attached, ARC automatically retrieves relevant document
                chunks per message, isolates them from overriding system rules, and shows source
                citations in Live Preview.
              </p>
              <Link
                href="/dashboard/knowledge"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--arc-accent-lavender)] hover:underline"
              >
                <BookOpen className="h-3.5 w-3.5" /> Manage documents in Research Studio →
              </Link>
            </div>
          )}

          {activeTab === "tools" && (
            <div className="space-y-4">
              <p className="text-xs text-[var(--arc-text-secondary)]">
                Enable deterministic built-in capabilities for this agent:
              </p>
              <div className="space-y-3">
                {[
                  {
                    id: "knowledge_citations",
                    title: "Inline Knowledge Citations",
                    desc: "Instructs the agent to cite [filename] when answering from Research Studio.",
                    accent: "lavender" as const,
                  },
                  {
                    id: "utc_clock",
                    title: "Current UTC Timestamp Context",
                    desc: "Provides accurate current date/time context to prevent stale date guesses.",
                    accent: "champagne" as const,
                  },
                ].map((tool) => {
                  const checked = enabledTools.includes(tool.id);
                  return (
                    <div key={tool.id} className="arc-glass-1 rounded-2xl p-4">
                      <ArcToggle
                        checked={checked}
                        onChange={(next) => {
                          if (next) setEnabledTools([...enabledTools, tool.id]);
                          else setEnabledTools(enabledTools.filter((t) => t !== tool.id));
                        }}
                        label={tool.title}
                        description={tool.desc}
                        accent={tool.accent}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === "settings" && (
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">Version Notes</label>
                <input
                  type="text"
                  value={versionNotes}
                  onChange={(e) => setVersionNotes(e.target.value)}
                  className="arc-input w-full px-3.5 py-2 text-sm"
                />
              </div>

              {selectedId ? (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => saveAssistant("new_version")}
                    className="arc-btn-secondary inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium"
                  >
                    <GitBranch className="h-3.5 w-3.5 text-[var(--arc-accent-lavender)]" /> Save as New Version
                  </button>
                  <button
                    type="button"
                    onClick={() => saveAssistant("duplicate")}
                    className="arc-btn-secondary inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium"
                  >
                    <Copy className="h-3.5 w-3.5 text-[var(--arc-accent-champagne)]" /> Duplicate Agent
                  </button>
                  <button
                    type="button"
                    onClick={() => saveAssistant("publish")}
                    className="arc-btn-secondary inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium"
                  >
                    <Rocket className="h-3.5 w-3.5 text-[var(--arc-accent-sage)]" /> Mark Published
                  </button>
                  <button
                    type="button"
                    onClick={() => saveAssistant("archive")}
                    className="inline-flex items-center justify-center gap-1.5 rounded-[16px] border border-[rgba(216,165,184,0.3)] bg-[rgba(216,165,184,0.08)] py-2.5 text-xs font-medium text-[var(--arc-accent-rose)]"
                  >
                    <Archive className="h-3.5 w-3.5" /> Archive Agent
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[var(--arc-text-muted)]">
                  Save your agent first to enable versioning, duplication, or publishing.
                </p>
              )}
            </div>
          )}
        </section>

        <section className="arc-glass-2 flex h-[540px] flex-col rounded-[24px] p-4 lg:col-span-4">
          <div className="flex items-center justify-between border-b border-[var(--arc-border-soft)] pb-3">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[var(--arc-accent-peach)]" />
              <h2 className="text-sm font-medium text-[var(--arc-text-primary)]">
                Live Conversation Preview
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setConversationId(null);
                setChatError("");
              }}
              className="text-[11px] text-[var(--arc-text-muted)] hover:text-[var(--arc-text-primary)]"
            >
              Clear
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto py-4 pr-1">
            {messages.length === 0 && (
              <div className="rounded-2xl border border-dashed border-[var(--arc-border)] p-5 text-center text-xs text-[var(--arc-text-muted)]">
                Send a message below to test your agent&apos;s instructions, model, and RAG retrieval
                in real time before deployment.
              </div>
            )}

            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-[var(--arc-accent-ivory)] font-medium text-[#242321]"
                      : "arc-glass-1 text-[var(--arc-text-primary)]"
                  }`}
                >
                  {m.content}
                </div>
                {m.citations && m.citations.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {m.citations.map((c, ci) => (
                      <span
                        key={ci}
                        className="rounded-full border border-[var(--arc-border)] bg-[rgba(43,41,40,0.65)] px-2 py-0.5 text-[10px] text-[var(--arc-accent-lavender)]"
                        title={c.excerpt}
                      >
                        {c.fileName} (#{c.chunkIndex + 1}, {c.score})
                      </span>
                    ))}
                  </div>
                )}
                {m.latencyMs !== undefined && (
                  <span className="mt-1 font-mono text-[10px] text-[var(--arc-text-muted)]">
                    {m.latencyMs} ms
                  </span>
                )}
              </div>
            ))}

            {sending && <div className="text-xs text-[var(--arc-text-muted)]">Generating response...</div>}

            {chatError && (
              <div className="rounded-2xl border border-[rgba(216,165,184,0.35)] bg-[rgba(216,165,184,0.1)] p-3 text-xs text-[var(--arc-accent-rose)]">
                {chatError}
              </div>
            )}
          </div>

          <form
            onSubmit={sendPreviewMessage}
            className="flex gap-2 border-t border-[var(--arc-border-soft)] pt-3"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask your agent..."
              className="arc-input min-w-0 flex-1 px-3 py-2 text-xs"
            />
            <button type="submit" disabled={sending} className="arc-btn-primary inline-flex items-center gap-1 px-3.5 py-2 text-xs">
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

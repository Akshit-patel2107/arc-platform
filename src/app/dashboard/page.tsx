"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowUpRight,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  FileText,
  FlaskConical,
  Loader2,
  Network,
  Paperclip,
  Plug,
  Plus,
  Send,
  Sparkles,
  XCircle,
} from "lucide-react";
import { AgentConstellation } from "@/components/workspace/AgentConstellation";
import { ArcPillTabs, ArcToggle } from "@/components/ui/ArcPrimitives";

const ArcHeroCore3D = dynamic(
  () => import("@/components/landing/ArcHeroCore3D").then((m) => m.ArcHeroCore3D),
  { ssr: false }
);

interface TaskStage {
  id: string;
  label: string;
  status: "pending" | "active" | "completed" | "failed";
  detail?: string;
}

interface ActivityEntry {
  timestamp: string;
  action: string;
  detail: string;
  agent: string;
}

interface AgentTask {
  id: string;
  title: string;
  objective: string;
  status: "queued" | "running" | "completed" | "failed";
  deliverable_type: string;
  assigned_agents_json: string;
  stages_json: string;
  activity_log_json: string;
  citations_json: string;
  deliverable_markdown: string;
  duration_ms: number | null;
  input_tokens: number;
  output_tokens: number;
  error_message: string | null;
  created_at: string;
}

interface WorkspaceResources {
  tasks: AgentTask[];
  assistants: Array<{
    id: string;
    name: string;
    provider: string;
    model_id: string;
    knowledge_base_id: string | null;
    version: number;
  }>;
  knowledgeBases: Array<{ id: string; name: string; ready_files: number }>;
  connections: Array<{
    id: string;
    provider: string;
    display_name: string;
    status: string;
    key_hint: string;
  }>;
}

const SUGGESTED_OBJECTIVES = [
  "Research a market opportunity",
  "Analyse a business",
  "Build a strategic plan",
  "Compare products",
  "Create a comprehensive report",
];

const SUGGESTION_PROMPTS: Record<string, string> = {
  "Research a market opportunity":
    "Research the market opportunity for an autonomous AI operations platform for small businesses, including target segments, adoption barriers, and positioning recommendations.",
  "Analyse a business":
    "Analyse the business model, pricing structure, strengths, and operational risks of a B2B SaaS product offering BYOK AI workflows.",
  "Build a strategic plan":
    "Build a 90-day strategic execution plan to launch an AI evaluation and assistant platform to universities and startup engineering teams.",
  "Compare products":
    "Compare internal custom AI assistants against external REST API evaluation workflows across reliability, latency, governance, and deployment effort.",
  "Create a comprehensive report":
    "Create a comprehensive executive briefing summarising our attached Knowledge Studio documentation, security controls, and evaluation methodology.",
};

export default function ArcWorkspacePage() {
  const [resources, setResources] = useState<WorkspaceResources | null>(null);
  const [loading, setLoading] = useState(true);

  const [objective, setObjective] = useState("");
  const [selectedAssistantId, setSelectedAssistantId] = useState("");
  const [selectedKbId, setSelectedKbId] = useState("");
  const [selectedConnectionId, setSelectedConnectionId] = useState("");
  const [useKnowledge, setUseKnowledge] = useState(true);
  const [structuredTables, setStructuredTables] = useState(true);

  const [executing, setExecuting] = useState(false);
  const [activeTask, setActiveTask] = useState<AgentTask | null>(null);
  const [execError, setExecError] = useState("");

  const [showActivityStream, setShowActivityStream] = useState(true);
  const [showTopology, setShowTopology] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<"all" | "completed" | "failed">("all");

  async function loadWorkspace() {
    try {
      const res = await fetch("/api/tasks");
      const data = await res.json();
      setResources(data);
      if (data.knowledgeBases?.length > 0 && !selectedKbId) {
        setSelectedKbId(data.knowledgeBases[0].id);
      }
      if (data.connections?.length > 0 && !selectedConnectionId) {
        setSelectedConnectionId(data.connections[0].id);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadWorkspace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleExecute(e: React.FormEvent) {
    e.preventDefault();
    if (!objective.trim() || executing) return;
    setExecError("");
    setExecuting(true);

    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          objective: objective.trim(),
          assistantId: selectedAssistantId || null,
          knowledgeBaseId: selectedKbId || null,
          providerConnectionId: selectedConnectionId || null,
          tools: { useKnowledge, structuredTables },
        }),
      });
      const data = await res.json();
      if (data.task) {
        setActiveTask(data.task);
      }
      if (!res.ok) {
        setExecError(data.error || "Execution could not complete.");
      }
      await loadWorkspace();
    } catch {
      setExecError("Network error communicating with ARC execution engine.");
    } finally {
      setExecuting(false);
    }
  }

  function resetToEmptyState() {
    setActiveTask(null);
    setExecError("");
  }

  const allTasks = resources?.tasks ?? [];
  const filteredTasks =
    historyFilter === "all"
      ? allTasks
      : allTasks.filter((t) => t.status === historyFilter);
  const hasConnectedProvider = (resources?.connections?.length ?? 0) > 0;

  const activeStages: TaskStage[] = activeTask
    ? JSON.parse(activeTask.stages_json || "[]")
    : executing
    ? [
        { id: "01", label: "Understanding objective", status: "completed" },
        { id: "02", label: "Building execution plan", status: "completed" },
        { id: "03", label: "Gathering information", status: "active" },
        { id: "04", label: "Analysing findings", status: "pending" },
        { id: "05", label: "Preparing deliverable", status: "pending" },
      ]
    : [];

  const activeAgents: string[] = activeTask
    ? JSON.parse(activeTask.assigned_agents_json || "[]")
    : executing
    ? ["Executive Agent", "Research Agent"]
    : [];

  const activityEntries: ActivityEntry[] = activeTask
    ? JSON.parse(activeTask.activity_log_json || "[]")
    : [];

  const citations: Array<{ fileName: string; chunkIndex: number; score: number; excerpt: string }> =
    activeTask ? JSON.parse(activeTask.citations_json || "[]") : [];

  if (loading) {
    return (
      <div className="space-y-6 py-8">
        <div className="mx-auto h-72 max-w-4xl animate-pulse rounded-[28px] bg-white/5" />
        <div className="mx-auto h-40 max-w-4xl animate-pulse rounded-[24px] bg-white/5" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Subtle Environment Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs text-[var(--arc-text-muted)]">
          <span
            className="h-2 w-2 rounded-full"
            style={{
              backgroundColor: hasConnectedProvider
                ? "var(--arc-accent-sage)"
                : "var(--arc-text-disabled)",
            }}
          />
          <span>
            {hasConnectedProvider
              ? `${resources?.connections.length} AI provider connected`
              : "No provider API key connected yet"}
          </span>
          {!hasConnectedProvider && (
            <Link
              href="/dashboard/integrations"
              className="text-[var(--arc-accent-peach)] underline-offset-4 hover:underline"
            >
              Connect key →
            </Link>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTopology((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
              showTopology
                ? "border-[rgba(201,184,167,0.35)] bg-[rgba(66,59,56,0.75)] text-[var(--arc-text-primary)]"
                : "border-[var(--arc-border)] bg-[rgba(43,41,40,0.55)] text-[var(--arc-text-secondary)] hover:text-[var(--arc-text-primary)]"
            }`}
          >
            <Network className="h-3.5 w-3.5 text-[var(--arc-accent-lavender)]" />
            Agent Topology
          </button>
          <Link
            href="/dashboard/builder"
            className="arc-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs"
          >
            <Bot className="h-3.5 w-3.5 text-[var(--arc-accent-champagne)]" />
            Create AI
          </Link>
          <Link
            href="/dashboard/testing"
            className="arc-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs"
          >
            <FlaskConical className="h-3.5 w-3.5 text-[var(--arc-accent-sage)]" />
            Start AI Test
          </Link>
        </div>
      </div>

      {/* Optional Spatial Agent Constellation */}
      <AnimatePresence>
        {showTopology && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24 }}
          >
            <AgentConstellation assignedAgents={activeAgents} isRunning={executing} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* CENTRAL FLOATING ARC AI WORKSPACE */}
      <section className="arc-glass-workspace relative overflow-hidden p-6 sm:p-10">
        {!activeTask && !executing ? (
          <div className="relative mx-auto max-w-3xl">
            <div className="pointer-events-none mx-auto -mt-4 mb-2 flex justify-center opacity-75">
              <ArcHeroCore3D size="ambient" />
            </div>

            <div className="relative z-10 -mt-10 text-center">
              <h1 className="text-2xl font-medium tracking-[-0.02em] text-[var(--arc-text-primary)] sm:text-4xl">
                What would you like ARC to accomplish?
              </h1>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[var(--arc-text-secondary)]">
                Give ARC an objective. It will plan the work, find the right tools, and help you
                move from intention to execution.
              </p>
            </div>

            {execError && (
              <div className="mt-6 rounded-2xl border border-[rgba(216,165,184,0.35)] bg-[rgba(216,165,184,0.1)] px-4 py-3 text-xs text-[var(--arc-accent-rose)]">
                {execError}
              </div>
            )}

            {/* Floating Smoked-Glass Command Surface */}
            <form
              onSubmit={handleExecute}
              className="arc-glass-2 mt-7 rounded-[24px] p-4 sm:p-5 transition duration-200 focus-within:border-[rgba(201,184,167,0.42)] focus-within:shadow-[0_18px_48px_rgba(0,0,0,0.3)]"
            >
              <textarea
                rows={3}
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="Tell ARC what you need accomplished..."
                className="w-full resize-none bg-transparent text-sm leading-relaxed text-[var(--arc-text-primary)] placeholder-[var(--arc-text-muted)] focus:outline-none sm:text-[15px]"
              />

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--arc-border-soft)] pt-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedAssistantId}
                    onChange={(e) => setSelectedAssistantId(e.target.value)}
                    aria-label="Select agent"
                    className="arc-input px-3 py-1.5 text-xs"
                  >
                    <option value="">Executive Agent (Default)</option>
                    {resources?.assistants.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.model_id})
                      </option>
                    ))}
                  </select>

                  <select
                    value={selectedKbId}
                    onChange={(e) => setSelectedKbId(e.target.value)}
                    aria-label="Select research knowledge base"
                    className="arc-input px-3 py-1.5 text-xs"
                  >
                    <option value="">No Knowledge Base</option>
                    {resources?.knowledgeBases.map((kb) => (
                      <option key={kb.id} value={kb.id}>
                        Docs: {kb.name} ({kb.ready_files})
                      </option>
                    ))}
                  </select>

                  <select
                    value={selectedConnectionId}
                    onChange={(e) => setSelectedConnectionId(e.target.value)}
                    aria-label="Select connected model provider"
                    className="arc-input px-3 py-1.5 text-xs"
                  >
                    <option value="">Auto Provider</option>
                    {resources?.connections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.display_name} ({c.provider})
                      </option>
                    ))}
                  </select>

                  <Link
                    href="/dashboard/knowledge"
                    className="arc-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px]"
                    title="Attach or manage documents in Research Studio"
                  >
                    <Paperclip className="h-3 w-3" /> Docs
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="hidden sm:block">
                    <ArcToggle
                      checked={useKnowledge}
                      onChange={setUseKnowledge}
                      label="RAG"
                      accent="lavender"
                    />
                  </div>
                  <div className="hidden sm:block">
                    <ArcToggle
                      checked={structuredTables}
                      onChange={setStructuredTables}
                      label="Tables"
                      accent="champagne"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={!objective.trim() || executing}
                    className="arc-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Execute
                  </button>
                </div>
              </div>
            </form>

            {/* Suggested Tasks */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              {SUGGESTED_OBJECTIVES.map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setObjective(SUGGESTION_PROMPTS[label] ?? label)}
                  className="rounded-full border border-[var(--arc-border)] bg-[rgba(53,49,47,0.45)] px-3.5 py-1.5 text-xs text-[var(--arc-text-secondary)] transition hover:border-[rgba(232,226,220,0.2)] hover:bg-[rgba(66,59,56,0.68)] hover:text-[var(--arc-text-primary)]"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* LIVE / COMPLETED TASK EXECUTION VIEW */
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--arc-border-soft)] pb-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-[var(--arc-border)] bg-[rgba(53,49,47,0.65)] px-3 py-0.5 text-[11px] font-medium text-[var(--arc-accent-champagne)]">
                    {activeTask?.deliverable_type ?? "Execution in progress"}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      executing
                        ? "bg-[rgba(184,165,219,0.16)] text-[var(--arc-accent-lavender)]"
                        : activeTask?.status === "completed"
                        ? "bg-[rgba(167,182,160,0.16)] text-[var(--arc-accent-sage)]"
                        : "bg-[rgba(216,165,184,0.16)] text-[var(--arc-accent-rose)]"
                    }`}
                  >
                    {executing
                      ? "Executing"
                      : activeTask?.status === "completed"
                      ? "Completed"
                      : "Attention Needed"}
                  </span>
                </div>
                <h2 className="mt-2.5 text-xl font-medium text-[var(--arc-text-primary)] sm:text-2xl">
                  {activeTask?.title ?? objective.slice(0, 72)}
                </h2>
                <p className="mt-1 text-xs text-[var(--arc-text-muted)]">
                  Assigned: {activeAgents.join(" • ")}
                  {activeTask?.duration_ms ? ` • ${(activeTask.duration_ms / 1000).toFixed(2)}s` : ""}
                </p>
              </div>

              <button
                type="button"
                onClick={resetToEmptyState}
                className="arc-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium"
              >
                <Plus className="h-3.5 w-3.5" /> New Objective
              </button>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-4">
                <div className="arc-glass-1 rounded-[20px] p-4">
                  <div className="mb-3 text-xs font-medium text-[var(--arc-text-muted)]">
                    Execution Stages
                  </div>
                  <div className="space-y-2">
                    {activeStages.map((stage) => (
                      <div
                        key={stage.id}
                        className={`rounded-xl px-3 py-2.5 text-xs transition ${
                          stage.status === "active"
                            ? "bg-[rgba(232,191,169,0.12)] text-[var(--arc-text-primary)] ring-1 ring-[rgba(232,191,169,0.28)]"
                            : stage.status === "failed"
                            ? "bg-[rgba(216,165,184,0.1)] text-[var(--arc-accent-rose)]"
                            : stage.status === "completed"
                            ? "text-[var(--arc-text-primary)]"
                            : "text-[var(--arc-text-disabled)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[11px] text-[var(--arc-accent-champagne)]">
                              {stage.id}
                            </span>
                            <span className="font-medium">{stage.label}</span>
                          </div>
                          {stage.status === "active" && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--arc-accent-peach)]" />
                          )}
                          {stage.status === "completed" && (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--arc-accent-sage)]" />
                          )}
                          {stage.status === "failed" && (
                            <XCircle className="h-3.5 w-3.5 text-[var(--arc-accent-rose)]" />
                          )}
                        </div>
                        {stage.detail && (
                          <div className="mt-1 pl-6 text-[11px] text-[var(--arc-text-muted)]">
                            {stage.detail}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="arc-glass-1 rounded-[20px] p-4">
                  <button
                    type="button"
                    onClick={() => setShowActivityStream((v) => !v)}
                    className="flex w-full items-center justify-between text-xs font-medium text-[var(--arc-text-primary)]"
                  >
                    <span>Activity Stream ({activityEntries.length})</span>
                    {showActivityStream ? (
                      <ChevronUp className="h-4 w-4 text-[var(--arc-text-muted)]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[var(--arc-text-muted)]" />
                    )}
                  </button>
                  {showActivityStream && (
                    <div className="mt-3 space-y-2.5 border-t border-[var(--arc-border-soft)] pt-3 text-xs">
                      {executing ? (
                        <div className="text-[var(--arc-text-muted)]">
                          Executing backend orchestration...
                        </div>
                      ) : activityEntries.length === 0 ? (
                        <div className="text-[var(--arc-text-muted)]">No tool activity recorded.</div>
                      ) : (
                        activityEntries.map((act, i) => (
                          <div key={i} className="space-y-0.5">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-medium text-[var(--arc-accent-lavender)]">
                                {act.action}
                              </span>
                              <span className="text-[var(--arc-text-muted)]">{act.agent}</span>
                            </div>
                            <p className="text-[11px] leading-relaxed text-[var(--arc-text-secondary)]">
                              {act.detail}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="arc-glass-1 rounded-[22px] p-5 sm:p-6 lg:col-span-8">
                {executing ? (
                  <div className="flex min-h-[260px] flex-col items-center justify-center text-center">
                    <Loader2 className="h-7 w-7 animate-spin text-[var(--arc-accent-champagne)]" />
                    <p className="mt-3 text-sm text-[var(--arc-text-primary)]">
                      Coordinating agents and generating structured deliverable...
                    </p>
                    <p className="mt-1 text-xs text-[var(--arc-text-muted)]">
                      Retrieving grounded documents and calling your configured provider.
                    </p>
                  </div>
                ) : activeTask?.error_message ? (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-[rgba(216,165,184,0.35)] bg-[rgba(216,165,184,0.1)] p-4 text-sm text-[var(--arc-accent-rose)]">
                      {activeTask.error_message}
                    </div>
                    <Link
                      href="/dashboard/integrations"
                      className="arc-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs"
                    >
                      <Plug className="h-3.5 w-3.5" /> Open Integration Hub
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--arc-border-soft)] pb-3 text-xs text-[var(--arc-text-muted)]">
                      <span>Deliverable Output</span>
                      <span>
                        {((activeTask?.input_tokens ?? 0) + (activeTask?.output_tokens ?? 0)).toLocaleString()}{" "}
                        tokens
                      </span>
                    </div>

                    <div className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--arc-text-primary)]">
                      {activeTask?.deliverable_markdown}
                    </div>

                    {citations.length > 0 && (
                      <div className="border-t border-[var(--arc-border-soft)] pt-4">
                        <div className="mb-2 text-xs font-medium text-[var(--arc-text-muted)]">
                          Referenced Knowledge Sources
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {citations.map((c, idx) => (
                            <span
                              key={idx}
                              title={c.excerpt}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--arc-border)] bg-[rgba(43,41,40,0.65)] px-3 py-1 text-[11px] text-[var(--arc-text-secondary)]"
                            >
                              <FileText className="h-3 w-3 text-[var(--arc-accent-lavender)]" />
                              {c.fileName} (#{c.chunkIndex + 1})
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* LAYERED CONTEXTUAL PANELS: TASK HISTORY & WORKSPACE SNAPSHOT */}
      <div className="grid min-w-0 gap-6 lg:grid-cols-12">
        <section className="arc-glass-2 min-w-0 overflow-hidden rounded-[24px] p-6 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[var(--arc-text-muted)]">
                Task History
              </span>
              <h2 className="mt-0.5 text-base font-medium text-[var(--arc-text-primary)]">
                Recent Executions
              </h2>
            </div>

            <ArcPillTabs
              value={historyFilter}
              onChange={setHistoryFilter}
              options={[
                { id: "all", label: "All tasks", count: allTasks.length },
                {
                  id: "completed",
                  label: "Completed",
                  count: allTasks.filter((t) => t.status === "completed").length,
                },
                {
                  id: "failed",
                  label: "Failed",
                  count: allTasks.filter((t) => t.status === "failed").length,
                },
              ]}
            />
          </div>

          {filteredTasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--arc-border)] p-6 text-center text-xs text-[var(--arc-text-muted)]">
              {allTasks.length === 0
                ? "Completed and attempted workspace objectives will appear here in a calm timeline. Click any item to inspect its full deliverable."
                : "No tasks match the selected filter."}
            </div>
          ) : (
            <div className="divide-y divide-[var(--arc-border-soft)]">
              {filteredTasks.map((task) => {
                const agents = JSON.parse(task.assigned_agents_json || "[]") as string[];
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => {
                      setActiveTask(task);
                      setExecError("");
                    }}
                    className="flex w-full min-w-0 max-w-full flex-col justify-between gap-2 overflow-hidden py-3.5 text-left transition hover:bg-[rgba(232,226,220,0.03)] sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              task.status === "completed"
                                ? "var(--arc-accent-sage)"
                                : task.status === "failed"
                                ? "var(--arc-accent-rose)"
                                : "var(--arc-accent-champagne)",
                          }}
                        />
                        <span className="block min-w-0 truncate text-sm font-medium text-[var(--arc-text-primary)]">
                          {task.title}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 pl-4.5 text-[11px] text-[var(--arc-text-muted)]">
                        <span>{task.deliverable_type}</span>
                        <span>•</span>
                        <span>{agents.slice(0, 3).join(", ")}</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3 pl-4.5 text-[11px] text-[var(--arc-text-muted)] sm:pl-0">
                      {task.duration_ms !== null && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Clock className="h-3 w-3" />
                          {(task.duration_ms / 1000).toFixed(1)}s
                        </span>
                      )}
                      <span>{task.created_at.slice(0, 10)}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-[var(--arc-accent-champagne)]" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <aside className="arc-glass-2 flex min-w-0 flex-col justify-between overflow-hidden rounded-[24px] p-6 lg:col-span-4">
          <div className="space-y-4">
            <div>
              <span className="text-xs font-medium text-[var(--arc-text-muted)]">
                Environment
              </span>
              <h2 className="mt-0.5 text-base font-medium text-[var(--arc-text-primary)]">
                Active Capabilities
              </h2>
            </div>

            <div className="space-y-2.5 text-xs">
              <Link
                href="/dashboard/builder"
                className="flex items-center justify-between rounded-2xl border border-[var(--arc-border-soft)] bg-[rgba(36,35,33,0.52)] px-4 py-3 transition hover:border-[rgba(232,226,220,0.18)]"
              >
                <span className="flex items-center gap-2.5 text-[var(--arc-text-primary)]">
                  <Bot className="h-4 w-4 text-[var(--arc-accent-champagne)]" /> Custom Agents
                </span>
                <span className="font-mono text-[var(--arc-text-muted)]">
                  {resources?.assistants.length ?? 0}
                </span>
              </Link>

              <Link
                href="/dashboard/knowledge"
                className="flex items-center justify-between rounded-2xl border border-[var(--arc-border-soft)] bg-[rgba(36,35,33,0.52)] px-4 py-3 transition hover:border-[rgba(232,226,220,0.18)]"
              >
                <span className="flex items-center gap-2.5 text-[var(--arc-text-primary)]">
                  <BookOpen className="h-4 w-4 text-[var(--arc-accent-lavender)]" /> Knowledge Bases
                </span>
                <span className="font-mono text-[var(--arc-text-muted)]">
                  {resources?.knowledgeBases.length ?? 0}
                </span>
              </Link>

              <Link
                href="/dashboard/integrations"
                className="flex items-center justify-between rounded-2xl border border-[var(--arc-border-soft)] bg-[rgba(36,35,33,0.52)] px-4 py-3 transition hover:border-[rgba(232,226,220,0.18)]"
              >
                <span className="flex items-center gap-2.5 text-[var(--arc-text-primary)]">
                  <Cpu className="h-4 w-4 text-[var(--arc-accent-peach)]" /> Connected Providers
                </span>
                <span className="font-mono text-[var(--arc-text-muted)]">
                  {resources?.connections.length ?? 0}
                </span>
              </Link>
            </div>
          </div>

          <div className="mt-5 border-t border-[var(--arc-border-soft)] pt-4 text-xs">
            <Link
              href="/dashboard/passports"
              className="inline-flex items-center gap-1.5 text-[var(--arc-accent-champagne)] hover:underline"
            >
              <Sparkles className="h-3.5 w-3.5" /> Inspect Quality Passports →
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}

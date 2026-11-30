"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Play, Plus, Scale, Trash2 } from "lucide-react";

interface ConnItem {
  id: string;
  provider: string;
  display_name: string;
  status: string;
}

interface SuiteItem {
  id: string;
  name: string;
  case_count: number;
}

interface ComparisonRow {
  label: string;
  provider: string;
  modelId: string;
  passed: number;
  failed: number;
  avgLatencyMs: number | null;
  totalTokens: number;
  estimatedCostUsd: number | null;
  avgScore: number;
}

interface ArenaResult {
  id: string;
  model_label: string;
  prompt: string;
  actual_response: string;
  passed: number;
  score: number;
  latency_ms: number | null;
  error_message: string | null;
}

const DEFAULT_MODEL_BY_PROVIDER: Record<string, string> = {
  gemini: "gemini-2.5-flash",
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-haiku-latest",
  openai_compatible: "llama-3.3-70b-versatile",
};

export default function ModelArenaPage() {
  const [connections, setConnections] = useState<ConnItem[]>([]);
  const [suites, setSuites] = useState<SuiteItem[]>([]);
  const [selectedSuiteId, setSelectedSuiteId] = useState("");
  const [systemInstructions, setSystemInstructions] = useState(
    "You are a precise AI assistant. Answer factually and concisely."
  );

  const [participants, setParticipants] = useState<
    Array<{ providerConnectionId: string; modelId: string; temperature: number }>
  >([]);

  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [comparison, setComparison] = useState<ComparisonRow[]>([]);
  const [results, setResults] = useState<ArenaResult[]>([]);

  useEffect(() => {
    Promise.all([fetch("/api/providers"), fetch("/api/testing/suites")]).then(
      async ([pRes, sRes]) => {
        const pData = await pRes.json();
        const sData = await sRes.json();
        const conns: ConnItem[] = pData.connections ?? [];
        const sList: SuiteItem[] = sData.suites ?? [];
        setConnections(conns);
        setSuites(sList);
        if (sList.length > 0) setSelectedSuiteId(sList[0].id);
        if (conns.length > 0) {
          const first = conns[0];
          setParticipants([
            {
              providerConnectionId: first.id,
              modelId: DEFAULT_MODEL_BY_PROVIDER[first.provider] ?? "gemini-2.5-flash",
              temperature: 0.2,
            },
            {
              providerConnectionId: conns[1]?.id ?? first.id,
              modelId:
                conns[1]?.provider === "gemini" || first.provider === "gemini"
                  ? "gemini-2.5-pro"
                  : DEFAULT_MODEL_BY_PROVIDER[conns[1]?.provider ?? first.provider] ?? "gpt-4o",
              temperature: 0.2,
            },
          ]);
        }
      }
    );
  }, []);

  async function runArena() {
    setError("");
    setRunning(true);
    try {
      const res = await fetch("/api/arena/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          testSuiteId: selectedSuiteId,
          systemInstructions,
          participants,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Arena comparison failed.");
      } else {
        setComparison(data.comparison ?? []);
        setResults(data.results ?? []);
      }
    } catch {
      setError("Network error running Model Arena.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <span className="font-mono text-xs text-[var(--arc-accent-lavender)]">ARC MODEL ARENA</span>
        <h1 className="mt-1 text-2xl font-semibold">Side-by-Side Model Benchmarking</h1>
        <p className="mt-1 text-sm text-[var(--arc-text-secondary)]">
          Run identical prompts from a Test Suite across two or more model configurations and
          inspect real latency, tokens, cost estimates, and raw responses.
        </p>
      </div>

      {connections.length === 0 && (
        <div className="rounded-2xl border border-[rgba(184,165,219,0.34)] bg-[rgba(184,165,219,0.14)] p-4 text-xs text-[var(--arc-accent-lavender)]">
          No provider API keys connected yet.{" "}
          <Link href="/dashboard/integrations" className="underline font-medium">
            Connect at least one key in Integration Hub
          </Link>{" "}
          to run live Arena benchmarks.
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[rgba(216,165,184,0.35)] bg-[rgba(216,165,184,0.12)] p-3 text-xs text-[var(--arc-accent-rose)]">
          {error}
        </div>
      )}

      {/* Configuration */}
      <section className="arc-glass-2 rounded-2xl p-6 space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">Shared Test Suite</label>
            <select
              value={selectedSuiteId}
              onChange={(e) => setSelectedSuiteId(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2.5 text-sm text-[var(--arc-text-primary)]"
            >
              {suites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.case_count} cases)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">Shared System Instructions</label>
            <input
              type="text"
              value={systemInstructions}
              onChange={(e) => setSystemInstructions(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2.5 text-sm text-[var(--arc-text-primary)]"
            />
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--arc-text-primary)]">
              Contender Configurations ({participants.length}/4)
            </span>
            {participants.length < 4 && connections.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setParticipants([
                    ...participants,
                    {
                      providerConnectionId: connections[0].id,
                      modelId: DEFAULT_MODEL_BY_PROVIDER[connections[0].provider] ?? "",
                      temperature: 0.3,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs text-[var(--arc-accent-lavender)]"
              >
                <Plus className="h-3.5 w-3.5" /> Add Model
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {participants.map((p, idx) => (
              <div
                key={idx}
                className="flex flex-col gap-2 rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-[var(--arc-accent-lavender)]">Model #{idx + 1}</span>
                  {participants.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        setParticipants(participants.filter((_, i) => i !== idx))
                      }
                      className="text-[var(--arc-text-secondary)] hover:text-[var(--arc-accent-rose)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <select
                  value={p.providerConnectionId}
                  onChange={(e) => {
                    const next = [...participants];
                    next[idx].providerConnectionId = e.target.value;
                    setParticipants(next);
                  }}
                  className="rounded-lg border border-white/15 bg-[var(--arc-bg)] px-3 py-1.5 text-xs text-[var(--arc-text-primary)]"
                >
                  {connections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.display_name} ({c.provider})
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={p.modelId}
                    onChange={(e) => {
                      const next = [...participants];
                      next[idx].modelId = e.target.value;
                      setParticipants(next);
                    }}
                    placeholder="Model ID (e.g. gemini-2.5-flash)"
                    className="flex-1 rounded-lg border border-white/15 bg-[var(--arc-bg)] px-3 py-1.5 font-mono text-xs text-[var(--arc-text-primary)]"
                  />
                  <input
                    type="number"
                    min={0}
                    max={1.5}
                    step={0.1}
                    value={p.temperature}
                    onChange={(e) => {
                      const next = [...participants];
                      next[idx].temperature = Number(e.target.value);
                      setParticipants(next);
                    }}
                    className="w-20 rounded-lg border border-white/15 bg-[var(--arc-bg)] px-2 py-1.5 text-xs text-[var(--arc-text-primary)]"
                    title="Temperature"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={running || participants.length < 2 || !selectedSuiteId}
          onClick={runArena}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--arc-accent-lavender)] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          <Play className="h-4 w-4" />
          {running ? "Benchmarking Models..." : "Run Arena Comparison"}
        </button>
      </section>

      {/* Comparison Summary */}
      {comparison.length > 0 && (
        <section className="space-y-4">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Scale className="h-4 w-4 text-[var(--arc-accent-lavender)]" /> Comparison Results
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {comparison.map((c) => (
              <div key={c.label} className="arc-glass rounded-2xl p-5 space-y-3">
                <div>
                  <div className="font-mono text-xs uppercase text-[var(--arc-accent-lavender)]">{c.provider}</div>
                  <div className="text-base font-semibold text-[var(--arc-text-primary)]">{c.modelId}</div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-[rgba(36,35,33,0.58)] p-2.5">
                    <div className="text-[var(--arc-text-secondary)]">Pass / Fail</div>
                    <div className="mt-0.5 font-semibold text-[var(--arc-accent-champagne)]">
                      {c.passed} / {c.passed + c.failed}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[rgba(36,35,33,0.58)] p-2.5">
                    <div className="text-[var(--arc-text-secondary)]">Avg Score</div>
                    <div className="mt-0.5 font-semibold text-[var(--arc-text-primary)]">{c.avgScore}/100</div>
                  </div>
                  <div className="rounded-xl bg-[rgba(36,35,33,0.58)] p-2.5">
                    <div className="text-[var(--arc-text-secondary)]">Avg Latency</div>
                    <div className="mt-0.5 font-mono text-[var(--arc-text-primary)]">
                      {c.avgLatencyMs ? `${c.avgLatencyMs} ms` : "Unavailable"}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[rgba(36,35,33,0.58)] p-2.5">
                    <div className="text-[var(--arc-text-secondary)]">Tokens / Cost</div>
                    <div className="mt-0.5 font-mono text-[var(--arc-text-primary)]">
                      {c.totalTokens} •{" "}
                      {c.estimatedCostUsd !== null ? `$${c.estimatedCostUsd}` : "N/A"}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="arc-glass-2 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-semibold">Raw Model Responses</h3>
            {results.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-3.5 text-xs"
              >
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-[var(--arc-accent-lavender)]">{r.model_label}</span>
                  <span className={r.passed ? "text-[var(--arc-accent-champagne)]" : "text-[var(--arc-accent-rose)]"}>
                    {r.passed ? "PASS" : "FAIL"} ({r.score}/100)
                  </span>
                </div>
                <div className="mt-1 font-medium text-[var(--arc-text-primary)]">{r.prompt}</div>
                {r.actual_response && (
                  <p className="mt-2 rounded-lg bg-white/5 p-2.5 text-[var(--arc-text-secondary)]">
                    {r.actual_response}
                  </p>
                )}
                {r.error_message && (
                  <p className="mt-1.5 text-[var(--arc-accent-rose)]">Error: {r.error_message}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

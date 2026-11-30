"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, GitBranch, Sparkles } from "lucide-react";

interface RunItem {
  id: string;
  suite_name: string;
  total_cases: number;
  passed_cases: number;
  failed_cases: number;
  started_at: string;
}

interface ProposalData {
  assistant: {
    id: string;
    name: string;
    version: number;
    system_instructions: string;
    temperature: number;
    max_tokens: number;
  } | null;
  failedCount: number;
  totalCount: number;
  proposal: {
    diagnostics: Array<{
      area: string;
      severity: string;
      finding: string;
      recommendation: string;
    }>;
    proposedInstructions: string;
    proposedTemperature: number;
    proposedMaxTokens: number;
    proposedTestCases: Array<{
      category: string;
      prompt: string;
      expectedAnswer: string;
      requiredKeywords: string[];
    }>;
  };
}

export default function ImprovementEnginePage() {
  const [runs, setRuns] = useState<RunItem[]>([]);
  const [selectedRunId, setSelectedRunId] = useState("");
  const [analysis, setAnalysis] = useState<ProposalData | null>(null);
  const [editedInstructions, setEditedInstructions] = useState("");
  const [editedTemp, setEditedTemp] = useState(0.3);
  const [editedMaxTokens, setEditedMaxTokens] = useState(1024);
  const [includeRegressionCases, setIncludeRegressionCases] = useState(true);

  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState("");
  const [createdVersion, setCreatedVersion] = useState<{ id: string; version: number } | null>(
    null
  );

  useEffect(() => {
    fetch("/api/testing/suites")
      .then((r) => r.json())
      .then((d) => {
        const list: RunItem[] = d.runs ?? [];
        setRuns(list);
        const params = new URLSearchParams(window.location.search);
        const qRun = params.get("runId");
        if (qRun) setSelectedRunId(qRun);
        else if (list.length > 0) setSelectedRunId(list[0].id);
      });
  }, []);

  async function analyzeRun() {
    if (!selectedRunId) return;
    setLoading(true);
    setError("");
    setCreatedVersion(null);
    try {
      const res = await fetch("/api/improve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "analyze", testRunId: selectedRunId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Analysis failed.");
      } else {
        setAnalysis(data);
        setEditedInstructions(data.proposal.proposedInstructions);
        setEditedTemp(data.proposal.proposedTemperature);
        setEditedMaxTokens(data.proposal.proposedMaxTokens);
      }
    } finally {
      setLoading(false);
    }
  }

  async function approveAndCreateVersion() {
    if (!analysis?.assistant) {
      setError("This run targeted an external endpoint. Apply improvements directly to your external app, or link an ARC Assistant.");
      return;
    }
    setApplying(true);
    setError("");
    try {
      const res = await fetch("/api/improve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "apply",
          testRunId: selectedRunId,
          assistantId: analysis.assistant.id,
          approvedInstructions: editedInstructions,
          approvedTemperature: editedTemp,
          approvedMaxTokens: editedMaxTokens,
          addSuggestedCases: includeRegressionCases ? analysis.proposal.proposedTestCases : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create new assistant version.");
      } else {
        setCreatedVersion({ id: data.assistant.id, version: data.assistant.version });
      }
    } finally {
      setApplying(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <span className="font-mono text-xs text-[var(--arc-accent-lavender)]">ARC IMPROVEMENT ENGINE</span>
        <h1 className="mt-1 text-2xl font-semibold">Evidence-Based Prompt &amp; Config Upgrades</h1>
        <p className="mt-1 text-sm text-[var(--arc-text-secondary)]">
          Inspect real failed test cases, review suggested upgrades, approve a new assistant
          version (preserving old versions), and verify the improvement in Testing Lab.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-[rgba(216,165,184,0.35)] bg-[rgba(216,165,184,0.12)] p-3 text-xs text-[var(--arc-accent-rose)]">
          {error}
        </div>
      )}

      <div className="arc-glass-2 flex flex-col gap-3 rounded-2xl p-5 sm:flex-row">
        <select
          value={selectedRunId}
          onChange={(e) => setSelectedRunId(e.target.value)}
          className="flex-1 rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2.5 text-sm text-[var(--arc-text-primary)]"
        >
          <option value="">Select a Test Run to analyze...</option>
          {runs.map((r) => (
            <option key={r.id} value={r.id}>
              {r.suite_name} — {r.failed_cases} failed / {r.total_cases} total ({r.started_at.slice(0, 16)})
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={loading || !selectedRunId}
          onClick={analyzeRun}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--arc-accent-lavender)] px-5 py-2.5 text-xs font-semibold text-[#242321] disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          {loading ? "Analyzing Failures..." : "Analyze Test Run"}
        </button>
      </div>

      {analysis && (
        <div className="space-y-6">
          {/* Diagnostics */}
          <section className="arc-glass-2 rounded-2xl p-6 space-y-3">
            <h2 className="text-base font-semibold">
              Diagnostic Findings ({analysis.failedCount} failed out of {analysis.totalCount} cases)
            </h2>
            {analysis.proposal.diagnostics.map((d, i) => (
              <div
                key={i}
                className="rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-4 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--arc-text-primary)]">{d.area}</span>
                  <span className="rounded-full bg-[rgba(184,165,219,0.14)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--arc-accent-lavender)]">
                    {d.severity}
                  </span>
                </div>
                <p className="mt-1.5 text-[var(--arc-accent-rose)]">{d.finding}</p>
                <p className="mt-1 text-[var(--arc-text-secondary)]">Recommendation: {d.recommendation}</p>
              </div>
            ))}
          </section>

          {/* Approval Editor */}
          <section className="arc-glass-2 rounded-2xl p-6 space-y-4">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <GitBranch className="h-4 w-4 text-[var(--arc-accent-champagne)]" /> Approve New Assistant Version
            </h2>
            <p className="text-xs text-[var(--arc-text-secondary)]">
              Approving creates a new version (never overwriting your previous configuration).
              Improvements remain unverified until you re-run Testing Lab.
            </p>

            <textarea
              rows={7}
              value={editedInstructions}
              onChange={(e) => setEditedInstructions(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] p-3.5 text-sm text-[var(--arc-text-primary)]"
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">
                  Suggested Temperature ({editedTemp})
                </label>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={1.5}
                  value={editedTemp}
                  onChange={(e) => setEditedTemp(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3 py-2 text-sm text-[var(--arc-text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">Suggested Max Tokens</label>
                <input
                  type="number"
                  min={64}
                  max={8192}
                  value={editedMaxTokens}
                  onChange={(e) => setEditedMaxTokens(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3 py-2 text-sm text-[var(--arc-text-primary)]"
                />
              </div>
            </div>

            {analysis.proposal.proposedTestCases.length > 0 && (
              <label className="flex items-center gap-2 text-xs text-[var(--arc-text-primary)]">
                <input
                  type="checkbox"
                  checked={includeRegressionCases}
                  onChange={(e) => setIncludeRegressionCases(e.target.checked)}
                />
                Also add {analysis.proposal.proposedTestCases.length} regression test case(s) to
                the suite
              </label>
            )}

            <button
              type="button"
              disabled={applying || !analysis.assistant}
              onClick={approveAndCreateVersion}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--arc-accent-champagne)] px-5 py-2.5 text-xs font-semibold text-[#242321] disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {applying ? "Creating New Version..." : "Approve & Create New Assistant Version"}
            </button>

            {createdVersion && (
              <div className="rounded-xl border border-[rgba(201,184,167,0.34)] bg-[rgba(201,184,167,0.14)] p-4 text-xs text-[var(--arc-accent-champagne)]">
                Created Assistant Version <strong>v{createdVersion.version}</strong>. Now re-run
                your test suite to verify whether pass rate improved:{" "}
                <Link href="/dashboard/testing" className="inline-flex items-center gap-1 underline font-semibold">
                  Open Testing Lab <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { BadgeCheck, Globe, Lock, Printer, Share2, ShieldCheck } from "lucide-react";

interface PassportItem {
  id: string;
  test_run_id: string;
  version: number;
  title: string;
  methodology_label: string;
  summary_metrics_json: string;
  security_checks_json: string;
  is_public: number;
  share_token: string | null;
  created_at: string;
  suite_name: string;
}

interface RunOpt {
  id: string;
  suite_name: string;
  total_cases: number;
  passed_cases: number;
  started_at: string;
}

export default function QualityPassportsPage() {
  const [passports, setPassports] = useState<PassportItem[]>([]);
  const [runs, setRuns] = useState<RunOpt[]>([]);
  const [selectedRunId, setSelectedRunId] = useState("");
  const [selectedPassportId, setSelectedPassportId] = useState("");
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadAll() {
    const [pRes, tRes] = await Promise.all([
      fetch("/api/passports"),
      fetch("/api/testing/suites"),
    ]);
    const pData = await pRes.json();
    const tData = await tRes.json();
    const pList: PassportItem[] = pData.passports ?? [];
    const rList: RunOpt[] = tData.runs ?? [];
    setPassports(pList);
    setRuns(rList);

    const params = new URLSearchParams(window.location.search);
    const qRun = params.get("runId");
    if (qRun) setSelectedRunId(qRun);
    else if (!selectedRunId && rList.length > 0) setSelectedRunId(rList[0].id);

    if (!selectedPassportId && pList.length > 0) setSelectedPassportId(pList[0].id);
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function generatePassport(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRunId) {
      setError("Run an evaluation campaign in Testing Lab first.");
      return;
    }
    setError("");
    setNotice("");
    const res = await fetch("/api/passports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ testRunId: selectedRunId, title: title || undefined }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "Failed to generate Quality Passport.");
    else {
      setTitle("");
      setSelectedPassportId(data.passport.id);
      setNotice("Versioned Quality Passport generated from real test results.");
      loadAll();
    }
  }

  async function toggleShare(p: PassportItem) {
    const res = await fetch("/api/passports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "toggle_share",
        passportId: p.id,
        isPublic: p.is_public === 0,
      }),
    });
    if (res.ok) loadAll();
  }

  const active = passports.find((p) => p.id === selectedPassportId) ?? passports[0] ?? null;
  const metrics = active ? JSON.parse(active.summary_metrics_json || "{}") : null;
  const secChecks = active
    ? (JSON.parse(active.security_checks_json || "[]") as Array<{
        check: string;
        status: string;
        detail: string;
      }>)
    : [];

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <span className="font-mono text-xs text-[var(--arc-accent-champagne)]">ARC QUALITY PASSPORT</span>
          <h1 className="mt-1 text-2xl font-semibold">Reproducible Evaluation Reports</h1>
        </div>
        {active && (
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[var(--arc-charcoal)] px-4 py-2 text-xs font-medium text-[var(--arc-text-primary)] hover:bg-white/10"
          >
            <Printer className="h-4 w-4" /> Export PDF / Print
          </button>
        )}
      </div>

      {error && (
        <div className="no-print rounded-xl border border-[rgba(216,165,184,0.35)] bg-[rgba(216,165,184,0.12)] p-3 text-xs text-[var(--arc-accent-rose)]">
          {error}
        </div>
      )}
      {notice && (
        <div className="no-print rounded-xl border border-[rgba(201,184,167,0.34)] bg-[rgba(201,184,167,0.14)] p-3 text-xs text-[var(--arc-accent-champagne)]">
          {notice}
        </div>
      )}

      {/* Generator */}
      <form
        onSubmit={generatePassport}
        className="no-print arc-glass-2 grid gap-3 rounded-2xl p-5 sm:grid-cols-4"
      >
        <select
          value={selectedRunId}
          onChange={(e) => setSelectedRunId(e.target.value)}
          className="sm:col-span-2 rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3 py-2 text-xs text-[var(--arc-text-primary)]"
        >
          <option value="">Select completed Test Run...</option>
          {runs.map((r) => (
            <option key={r.id} value={r.id}>
              {r.suite_name} ({r.passed_cases}/{r.total_cases} passed • {r.started_at.slice(0, 16)})
            </option>
          ))}
        </select>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Optional report title..."
          className="rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3 py-2 text-xs text-[var(--arc-text-primary)]"
        />
        <button
          type="submit"
          className="rounded-xl bg-[var(--arc-accent-champagne)] px-4 py-2 text-xs font-semibold text-[#242321]"
        >
          + Generate Passport
        </button>
      </form>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Saved Passports List */}
        <aside className="no-print arc-glass-2 rounded-2xl p-4 lg:col-span-4 space-y-2">
          <h2 className="mb-2 text-sm font-semibold">Saved Passports ({passports.length})</h2>
          {passports.length === 0 ? (
            <p className="text-xs text-[var(--arc-text-secondary)]">
              No Quality Passports generated yet. Run a test suite first, then generate one above.
            </p>
          ) : (
            passports.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPassportId(p.id)}
                className={`w-full rounded-xl p-3 text-left text-xs transition ${
                  active?.id === p.id
                    ? "bg-[rgba(201,184,167,0.14)] ring-1 ring-[rgba(201,184,167,0.38)]"
                    : "bg-[rgba(36,35,33,0.58)] hover:bg-white/5"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[var(--arc-text-primary)]">{p.title}</span>
                  <span className="font-mono text-[11px] text-[var(--arc-accent-champagne)]">v{p.version}</span>
                </div>
                <div className="mt-1 text-[11px] text-[var(--arc-text-secondary)]">{p.created_at.slice(0, 16)}</div>
              </button>
            ))
          )}
        </aside>

        {/* Report Document */}
        <section className="lg:col-span-8">
          {active && metrics ? (
            <div className="arc-glass rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-start">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-[rgba(201,184,167,0.34)] bg-[rgba(201,184,167,0.14)] px-3 py-1 font-mono text-[11px] text-[var(--arc-accent-champagne)]">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    {active.methodology_label}
                  </div>
                  <h2 className="mt-3 text-2xl font-semibold text-[var(--arc-text-primary)]">{active.title}</h2>
                  <p className="mt-1 font-mono text-xs text-[var(--arc-text-secondary)]">
                    Passport v{active.version} • Run ID: {active.test_run_id} •{" "}
                    {metrics.evaluationTimestamp}
                  </p>
                </div>

                <div className="no-print flex flex-col items-end gap-2">
                  <button
                    type="button"
                    onClick={() => toggleShare(active)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3 py-1.5 text-xs text-[var(--arc-text-primary)]"
                  >
                    {active.is_public ? (
                      <>
                        <Globe className="h-3.5 w-3.5 text-[var(--arc-accent-champagne)]" /> Public Link Enabled
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5 text-[var(--arc-text-secondary)]" /> Private (Enable Share)
                      </>
                    )}
                  </button>
                  {active.is_public === 1 && active.share_token && (
                    <a
                      href={`/share/passport/${active.share_token}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-[var(--arc-accent-champagne)] hover:underline"
                    >
                      <Share2 className="h-3 w-3" /> Open Shareable Report
                    </a>
                  )}
                </div>
              </div>

              {/* Metrics Grid */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-3.5">
                  <div className="text-xs text-[var(--arc-text-secondary)]">Pass Rate</div>
                  <div className="mt-1 text-xl font-semibold text-[var(--arc-accent-champagne)]">
                    {metrics.passRatePercent}% ({metrics.passedCases}/{metrics.totalCases})
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-3.5">
                  <div className="text-xs text-[var(--arc-text-secondary)]">Weighted Score</div>
                  <div className="mt-1 text-xl font-semibold text-[var(--arc-text-primary)]">
                    {metrics.avgScore}/100
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-3.5">
                  <div className="text-xs text-[var(--arc-text-secondary)]">Avg Latency</div>
                  <div className="mt-1 font-mono text-lg text-[var(--arc-text-primary)]">
                    {metrics.avgLatencyMs ? `${metrics.avgLatencyMs}ms` : "N/A"}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-3.5">
                  <div className="text-xs text-[var(--arc-text-secondary)]">Tokens / Cost</div>
                  <div className="mt-1 font-mono text-sm text-[var(--arc-text-primary)]">
                    {metrics.totalTokens} •{" "}
                    {metrics.estimatedCostUsd !== null ? `$${metrics.estimatedCostUsd}` : "N/A"}
                  </div>
                </div>
              </div>

              {/* Previous Run Comparison */}
              {metrics.previousComparison && (
                <div className="rounded-xl border border-[rgba(184,165,219,0.34)] bg-[rgba(184,165,219,0.14)] p-4 text-xs">
                  <strong className="text-[var(--arc-accent-lavender)]">Comparison vs Previous Run:</strong>{" "}
                  Previous pass rate was {metrics.previousComparison.previousPassRatePercent}% (delta:{" "}
                  {metrics.previousComparison.deltaPassRatePercent >= 0 ? "+" : ""}
                  {metrics.previousComparison.deltaPassRatePercent}%).
                </div>
              )}

              {/* Configuration Snapshot */}
              <div className="rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-4 text-xs">
                <div className="mb-2 font-semibold text-[var(--arc-text-primary)]">
                  Reproducible Target Snapshot
                </div>
                <pre className="overflow-x-auto font-mono text-[11px] text-[var(--arc-text-secondary)]">
                  {JSON.stringify(metrics.configSnapshot, null, 2)}
                </pre>
              </div>

              {/* Security Checks */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldCheck className="h-4 w-4 text-[var(--arc-accent-champagne)]" /> Security Checks Performed
                </div>
                {secChecks.map((sc) => (
                  <div
                    key={sc.check}
                    className="flex items-start justify-between gap-3 rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-3 text-xs"
                  >
                    <div>
                      <div className="font-medium text-[var(--arc-text-primary)]">{sc.check}</div>
                      <div className="text-[var(--arc-text-secondary)]">{sc.detail}</div>
                    </div>
                    <span className="rounded-full bg-[rgba(201,184,167,0.14)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--arc-accent-champagne)]">
                      {sc.status}
                    </span>
                  </div>
                ))}
              </div>

              {/* Failed Cases Inspection */}
              <div className="space-y-2">
                <div className="text-sm font-semibold">
                  Failed Cases Inspection ({metrics.failedCasesDetail?.length ?? 0})
                </div>
                {metrics.failedCasesDetail?.length === 0 ? (
                  <p className="text-xs text-[var(--arc-accent-champagne)]">Zero failed cases in this run.</p>
                ) : (
                  metrics.failedCasesDetail?.map(
                    (
                      fc: { prompt: string; score: number; errorMessage?: string; notes?: { summary?: string } },
                      idx: number
                    ) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-[rgba(216,165,184,0.35)] bg-[rgba(216,165,184,0.12)] p-3 text-xs"
                      >
                        <div className="font-medium text-[var(--arc-text-primary)]">{fc.prompt}</div>
                        <div className="mt-1 text-[var(--arc-accent-rose)]">
                          {fc.errorMessage || fc.notes?.summary} (Score {fc.score}/100)
                        </div>
                      </div>
                    )
                  )
                )}
              </div>

              {/* Methodology */}
              <div className="border-t border-white/10 pt-4 text-xs text-[var(--arc-text-secondary)]">
                <strong className="text-[var(--arc-text-primary)]">Methodology:</strong>{" "}
                {metrics.methodologyExplanation}
              </div>
            </div>
          ) : (
            <div className="arc-glass-2 rounded-2xl p-10 text-center text-sm text-[var(--arc-text-secondary)]">
              Select or generate a Quality Passport to inspect the full report.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

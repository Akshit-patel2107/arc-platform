"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { BadgeCheck, Printer } from "lucide-react";
import { ArcLogo } from "@/components/brand/ArcLogo";

export default function PublicPassportPage() {
  const params = useParams<{ passportId: string }>();
  const [passport, setPassport] = useState<{
    title: string;
    version: number;
    methodology_label: string;
    workspace_name: string;
    summary_metrics_json: string;
    security_checks_json: string;
    created_at: string;
  } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/passports/public/${encodeURIComponent(params.passportId)}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) setError(d.error || "Quality Passport unavailable.");
        else setPassport(d.passport);
      })
      .catch(() => setError("Unable to load Quality Passport."));
  }, [params.passportId]);

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--arc-bg)] px-4">
        <ArcLogo size={36} />
        <p className="mt-6 text-sm text-[var(--arc-accent-rose)]">{error}</p>
        <Link href="/" className="mt-3 text-xs text-[var(--arc-accent-champagne)] hover:underline">
          Return to ARC
        </Link>
      </div>
    );
  }

  if (!passport) {
    return <div className="min-h-screen bg-[var(--arc-bg)] p-8 text-center text-sm text-[var(--arc-text-secondary)]">Loading...</div>;
  }

  const metrics = JSON.parse(passport.summary_metrics_json || "{}");
  const checks = JSON.parse(passport.security_checks_json || "[]") as Array<{
    check: string;
    status: string;
    detail: string;
  }>;

  return (
    <div className="min-h-screen bg-[var(--arc-bg)] px-4 py-10 text-[var(--arc-text-primary)]">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="no-print flex items-center justify-between">
          <Link href="/">
            <ArcLogo size={30} />
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-4 py-2 text-xs"
          >
            <Printer className="h-3.5 w-3.5" /> Print / PDF
          </button>
        </div>

        <div className="arc-glass rounded-2xl p-7 space-y-6">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(201,184,167,0.14)] px-3 py-1 font-mono text-[11px] text-[var(--arc-accent-champagne)]">
              <BadgeCheck className="h-3.5 w-3.5" /> {passport.methodology_label}
            </span>
            <h1 className="mt-3 text-2xl font-semibold">{passport.title}</h1>
            <p className="mt-1 text-xs text-[var(--arc-text-secondary)]">
              Workspace: {passport.workspace_name} • Version v{passport.version} •{" "}
              {metrics.evaluationTimestamp}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-[rgba(36,35,33,0.58)] p-3.5">
              <div className="text-xs text-[var(--arc-text-secondary)]">Pass Rate</div>
              <div className="mt-1 text-lg font-semibold text-[var(--arc-accent-champagne)]">
                {metrics.passRatePercent}% ({metrics.passedCases}/{metrics.totalCases})
              </div>
            </div>
            <div className="rounded-xl bg-[rgba(36,35,33,0.58)] p-3.5">
              <div className="text-xs text-[var(--arc-text-secondary)]">Score</div>
              <div className="mt-1 text-lg font-semibold">{metrics.avgScore}/100</div>
            </div>
            <div className="rounded-xl bg-[rgba(36,35,33,0.58)] p-3.5">
              <div className="text-xs text-[var(--arc-text-secondary)]">Avg Latency</div>
              <div className="mt-1 font-mono text-base">
                {metrics.avgLatencyMs ? `${metrics.avgLatencyMs}ms` : "N/A"}
              </div>
            </div>
            <div className="rounded-xl bg-[rgba(36,35,33,0.58)] p-3.5">
              <div className="text-xs text-[var(--arc-text-secondary)]">Tokens</div>
              <div className="mt-1 font-mono text-base">{metrics.totalTokens}</div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-sm font-semibold">Security Checks</div>
            {checks.map((c) => (
              <div
                key={c.check}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-3 text-xs"
              >
                <div>
                  <div className="font-medium">{c.check}</div>
                  <div className="text-[var(--arc-text-secondary)]">{c.detail}</div>
                </div>
                <span className="font-mono uppercase text-[var(--arc-accent-champagne)]">{c.status}</span>
              </div>
            ))}
          </div>

          <div className="border-t border-white/10 pt-4 text-xs text-[var(--arc-text-secondary)]">
            {metrics.methodologyExplanation}
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { Activity, Shield } from "lucide-react";

interface AnalyticsResponse {
  workspace: { name: string; plan: string; monthly_request_limit: number };
  byEventType: Array<{
    event_type: string;
    requests: number;
    input_tokens: number;
    output_tokens: number;
    avg_latency_ms: number | null;
    estimated_cost_usd: number;
  }>;
  byModel: Array<{
    provider: string;
    model_id: string;
    requests: number;
    total_tokens: number;
    avg_latency_ms: number | null;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    resource_type: string;
    details_json: string;
    created_at: string;
  }>;
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsResponse | null>(null);

  useEffect(() => {
    fetch("/api/analytics")
      .then((r) => r.json())
      .then((d) => setData(d));
  }, []);

  if (!data) {
    return <div className="h-48 animate-pulse rounded-2xl bg-white/5" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <span className="font-mono text-xs text-[var(--arc-accent-lavender)]">USAGE &amp; GOVERNANCE</span>
        <h1 className="mt-1 text-2xl font-semibold">Usage Metering &amp; Audit Logs</h1>
        <p className="mt-1 text-sm text-[var(--arc-text-secondary)]">
          Real recorded usage events and security audit trail for {data.workspace?.name}.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="arc-glass-2 rounded-2xl p-6">
          <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
            <Activity className="h-4 w-4 text-[var(--arc-accent-champagne)]" /> Usage by Capability
          </h2>
          {data.byEventType?.length === 0 ? (
            <p className="text-xs text-[var(--arc-text-secondary)]">No metered model or endpoint events yet.</p>
          ) : (
            <div className="space-y-2.5">
              {data.byEventType.map((row) => (
                <div
                  key={row.event_type}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-3.5 text-xs"
                >
                  <div>
                    <div className="font-mono font-medium text-[var(--arc-text-primary)]">{row.event_type}</div>
                    <div className="text-[var(--arc-text-secondary)]">
                      {row.input_tokens + row.output_tokens} tokens •{" "}
                      {row.avg_latency_ms ? `${row.avg_latency_ms}ms avg` : "n/a"}
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-[var(--arc-accent-champagne)]">{row.requests} runs</div>
                    <div className="text-[var(--arc-text-secondary)]">${Number(row.estimated_cost_usd).toFixed(4)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="arc-glass-2 rounded-2xl p-6">
          <h2 className="mb-4 text-base font-semibold">Usage by Provider &amp; Model</h2>
          {data.byModel?.length === 0 ? (
            <p className="text-xs text-[var(--arc-text-secondary)]">No model invocations recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {data.byModel.map((m, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-3.5 text-xs"
                >
                  <div>
                    <div className="font-medium text-[var(--arc-text-primary)]">{m.model_id}</div>
                    <div className="text-[var(--arc-text-secondary)] uppercase">{m.provider}</div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-[var(--arc-accent-lavender)]">{m.requests} calls</div>
                    <div className="text-[var(--arc-text-secondary)]">{m.total_tokens.toLocaleString()} tokens</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="arc-glass-2 rounded-2xl p-6">
        <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
          <Shield className="h-4 w-4 text-[var(--arc-accent-champagne)]" /> Workspace Security Audit Log
        </h2>
        <div className="space-y-2">
          {data.auditLogs?.map((log) => (
            <div
              key={log.id}
              className="flex flex-col justify-between gap-2 rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] px-4 py-2.5 text-xs sm:flex-row sm:items-center"
            >
              <div>
                <span className="font-mono font-medium text-[var(--arc-accent-champagne)]">{log.action}</span>{" "}
                <span className="text-[var(--arc-text-secondary)]">({log.resource_type})</span>
              </div>
              <span className="font-mono text-[11px] text-[var(--arc-text-secondary)]">{log.created_at}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

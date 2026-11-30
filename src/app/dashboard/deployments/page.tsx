"use client";

import React, { useEffect, useState } from "react";
import { Copy, ExternalLink, Pause, Play, Rocket, ShieldOff } from "lucide-react";

interface AssistantOpt {
  id: string;
  name: string;
  version: number;
  model_id: string;
}

interface DeploymentItem {
  id: string;
  assistant_id: string;
  assistant_name: string;
  assistant_version: number;
  model_id: string;
  public_slug: string;
  status: "active" | "paused" | "revoked";
  access_mode: "public" | "private_token";
  allowed_domains_json: string;
  daily_message_limit: number;
  widget_config_json: string;
}

export default function DeploymentCentrePage() {
  const [assistants, setAssistants] = useState<AssistantOpt[]>([]);
  const [deployments, setDeployments] = useState<DeploymentItem[]>([]);
  const [assistantId, setAssistantId] = useState("");
  const [accessMode, setAccessMode] = useState<"public" | "private_token">("public");
  const [allowedDomains, setAllowedDomains] = useState("");
  const [dailyLimit, setDailyLimit] = useState(250);
  const [widgetTitle, setWidgetTitle] = useState("ARC Assistant");
  const [welcomeMessage, setWelcomeMessage] = useState("Hello! How can I help you today?");
  const [accentColor, setAccentColor] = useState("#C9B8A7");

  const [issuedToken, setIssuedToken] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    const [aRes, dRes] = await Promise.all([
      fetch("/api/assistants"),
      fetch("/api/deployments"),
    ]);
    const aData = await aRes.json();
    const dData = await dRes.json();
    const aList: AssistantOpt[] = aData.assistants ?? [];
    setAssistants(aList);
    setDeployments(dData.deployments ?? []);
    if (!assistantId && aList.length > 0) setAssistantId(aList[0].id);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function publishAssistant(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setIssuedToken(null);

    const res = await fetch("/api/deployments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        assistantId,
        accessMode,
        allowedDomains: allowedDomains
          .split(",")
          .map((d) => d.trim())
          .filter(Boolean),
        dailyMessageLimit: dailyLimit,
        widgetConfig: {
          title: widgetTitle,
          welcomeMessage,
          accentColor,
          position: "bottom-right",
        },
      }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "Deployment failed.");
    else {
      setNotice("Assistant published! Shareable link and embed script are ready.");
      if (data.issuedPrivateToken) setIssuedToken(data.issuedPrivateToken);
      load();
    }
  }

  async function updateStatus(id: string, status: "active" | "paused" | "revoked") {
    await fetch("/api/deployments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    load();
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "https://your-arc-app.com";

  return (
    <div className="space-y-6">
      <div>
        <span className="font-mono text-xs text-[var(--arc-accent-champagne)]">ARC DEPLOYMENT CENTRE</span>
        <h1 className="mt-1 text-2xl font-semibold">Publish Links &amp; Website Widgets</h1>
        <p className="mt-1 text-sm text-[var(--arc-text-secondary)]">
          Deploy assistants securely. All chat traffic routes through the ARC backend so your
          provider API keys are never exposed in browser code.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-[rgba(216,165,184,0.35)] bg-[rgba(216,165,184,0.12)] p-3 text-xs text-[var(--arc-accent-rose)]">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-[rgba(201,184,167,0.34)] bg-[rgba(201,184,167,0.14)] p-3 text-xs text-[var(--arc-accent-champagne)]">
          {notice}
        </div>
      )}
      {issuedToken && (
        <div className="rounded-xl border border-[rgba(184,165,219,0.34)] bg-[rgba(184,165,219,0.14)] p-4 text-xs text-[var(--arc-accent-lavender)]">
          <strong>Private Access Token (save now — shown once):</strong>{" "}
          <code className="font-mono">{issuedToken}</code>
        </div>
      )}

      {/* Publish Form */}
      <form onSubmit={publishAssistant} className="arc-glass-2 rounded-2xl p-6 space-y-4">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Rocket className="h-4 w-4 text-[var(--arc-accent-champagne)]" /> Publish an Assistant
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">Assistant</label>
            <select
              value={assistantId}
              onChange={(e) => setAssistantId(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2.5 text-sm text-[var(--arc-text-primary)]"
            >
              {assistants.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} (v{a.version} • {a.model_id})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">Access Control</label>
            <select
              value={accessMode}
              onChange={(e) => setAccessMode(e.target.value as "public" | "private_token")}
              className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2.5 text-sm text-[var(--arc-text-primary)]"
            >
              <option value="public">Public Share Link &amp; Widget</option>
              <option value="private_token">Private (Requires Deployment Token)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">
              Allowed Domains (comma-separated, blank = any)
            </label>
            <input
              type="text"
              value={allowedDomains}
              onChange={(e) => setAllowedDomains(e.target.value)}
              placeholder="example.com, app.example.com"
              className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2 text-sm text-[var(--arc-text-primary)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">Daily Message Limit</label>
            <input
              type="number"
              min={10}
              max={10000}
              value={dailyLimit}
              onChange={(e) => setDailyLimit(Number(e.target.value))}
              className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2 text-sm text-[var(--arc-text-primary)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">Widget Title</label>
            <input
              type="text"
              value={widgetTitle}
              onChange={(e) => setWidgetTitle(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2 text-sm text-[var(--arc-text-primary)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">Widget Welcome Message</label>
            <input
              type="text"
              value={welcomeMessage}
              onChange={(e) => setWelcomeMessage(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2 text-sm text-[var(--arc-text-primary)]"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <label className="text-xs text-[var(--arc-text-secondary)]">Widget Accent Colour:</label>
          <input
            type="color"
            value={accentColor}
            onChange={(e) => setAccentColor(e.target.value)}
            className="h-8 w-12 cursor-pointer rounded border border-white/20 bg-transparent"
          />
        </div>

        <button
          type="submit"
          className="rounded-xl bg-[var(--arc-accent-champagne)] px-5 py-2.5 text-xs font-semibold text-[#242321]"
        >
          Publish Deployment
        </button>
      </form>

      {/* Active Deployments */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold">Deployments ({deployments.length})</h2>
        {deployments.length === 0 ? (
          <div className="arc-glass-2 rounded-2xl p-8 text-center text-xs text-[var(--arc-text-secondary)]">
            No deployments created yet.
          </div>
        ) : (
          deployments.map((d) => {
            const shareUrl = `${origin}/share/assistant/${d.public_slug}`;
            const embedSnippet = `<script src="${origin}/widget.js" data-arc-slug="${d.public_slug}" data-arc-origin="${origin}" async></script>`;
            return (
              <div key={d.id} className="arc-glass-2 rounded-2xl p-5 space-y-3">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[var(--arc-text-primary)]">
                        {d.assistant_name} (v{d.assistant_version})
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] uppercase ${
                          d.status === "active"
                            ? "bg-[rgba(201,184,167,0.14)] text-[var(--arc-accent-champagne)]"
                            : d.status === "paused"
                            ? "bg-[rgba(184,165,219,0.14)] text-[var(--arc-accent-lavender)]"
                            : "bg-[rgba(216,165,184,0.12)] text-[var(--arc-accent-rose)]"
                        }`}
                      >
                        {d.status}
                      </span>
                      <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px]">
                        {d.access_mode}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-[var(--arc-text-secondary)]">
                      Daily limit: {d.daily_message_limit} msgs • Slug: {d.public_slug}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`/share/assistant/${d.public_slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[rgba(201,184,167,0.34)] bg-[rgba(201,184,167,0.14)] px-3 py-1.5 text-xs text-[var(--arc-accent-champagne)]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Open Chat Link
                    </a>
                    {d.status === "active" ? (
                      <button
                        type="button"
                        onClick={() => updateStatus(d.id, "paused")}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[var(--arc-text-primary)]"
                      >
                        <Pause className="h-3.5 w-3.5" /> Pause
                      </button>
                    ) : d.status === "paused" ? (
                      <button
                        type="button"
                        onClick={() => updateStatus(d.id, "active")}
                        className="inline-flex items-center gap-1 rounded-lg border border-[rgba(201,184,167,0.34)] px-3 py-1.5 text-xs text-[var(--arc-accent-champagne)]"
                      >
                        <Play className="h-3.5 w-3.5" /> Resume
                      </button>
                    ) : null}
                    {d.status !== "revoked" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(d.id, "revoked")}
                        className="inline-flex items-center gap-1 rounded-lg border border-[rgba(216,165,184,0.35)] px-3 py-1.5 text-xs text-[var(--arc-accent-rose)]"
                      >
                        <ShieldOff className="h-3.5 w-3.5" /> Revoke
                      </button>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[var(--arc-bg)] p-3 text-xs">
                  <div className="mb-1 flex items-center justify-between text-[var(--arc-text-secondary)]">
                    <span>Shareable Link: {shareUrl}</span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(embedSnippet)}
                      className="inline-flex items-center gap-1 text-[var(--arc-accent-champagne)]"
                    >
                      <Copy className="h-3 w-3" /> Copy Widget Snippet
                    </button>
                  </div>
                  <code className="block overflow-x-auto font-mono text-[11px] text-[var(--arc-text-primary)]">
                    {embedSnippet}
                  </code>
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}

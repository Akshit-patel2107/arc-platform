"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, KeyRound, Plug, RefreshCw, Shield, Trash2 } from "lucide-react";

interface ProviderSpec {
  id: "gemini" | "openai" | "anthropic" | "openai_compatible";
  name: string;
  description: string;
  defaultModel: string;
  supportsEmbeddings: boolean;
}

interface Connection {
  id: string;
  provider: string;
  display_name: string;
  base_url: string | null;
  key_hint: string;
  status: string;
  last_validated_at: string | null;
  last_error: string | null;
}

export default function IntegrationsPage() {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [specs, setSpecs] = useState<ProviderSpec[]>([]);
  const [provider, setProvider] = useState<ProviderSpec["id"]>("gemini");
  const [displayName, setDisplayName] = useState("My Gemini Key");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [skipValidation, setSkipValidation] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    const res = await fetch("/api/providers");
    const data = await res.json();
    setConnections(data.connections ?? []);
    setSpecs(data.specs ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const res = await fetch("/api/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          displayName,
          apiKey,
          baseUrl: provider === "openai_compatible" ? baseUrl : "",
          skipValidation,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not connect API key.");
      } else {
        setNotice("Provider API key encrypted and saved securely.");
        setApiKey("");
        load();
      }
    } catch {
      setError("Network error while connecting provider.");
    } finally {
      setLoading(false);
    }
  }

  async function reverify(id: string) {
    setError("");
    setNotice("");
    const res = await fetch(`/api/providers/${id}`, { method: "PATCH" });
    const data = await res.json();
    if (data.valid) setNotice(data.message);
    else setError(data.message || "Validation failed.");
    load();
  }

  async function revoke(id: string) {
    await fetch(`/api/providers/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <span className="font-mono text-xs text-[var(--arc-accent-lavender)]">ARC INTEGRATION HUB (BYOK)</span>
        <h1 className="mt-1 text-2xl font-semibold">AI Model Providers</h1>
        <p className="mt-1 text-sm text-[var(--arc-text-secondary)]">
          Connect your own API keys. Keys are encrypted on the server with AES-256-GCM and never
          sent back to browsers.
        </p>
      </div>

      {/* Beginner Tip */}
      <div className="arc-glass rounded-2xl border-[rgba(184,165,219,0.34)] p-5 text-xs text-[var(--arc-text-secondary)]">
        <div className="flex items-start gap-3">
          <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[var(--arc-accent-champagne)]" />
          <div>
            <strong className="text-[var(--arc-text-primary)]">Beginner Tip:</strong> Start with{" "}
            <span className="text-[var(--arc-accent-champagne)]">Google Gemini</span> — you can generate a free-tier
            API key in Google AI Studio and paste it below. ARC validates the key live before
            saving.
          </div>
        </div>
      </div>

      {/* Add Key Form */}
      <form onSubmit={handleConnect} className="arc-glass-2 rounded-2xl p-6 space-y-4">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <KeyRound className="h-4 w-4 text-[var(--arc-accent-lavender)]" /> Connect Provider API Key
        </h2>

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

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs text-[var(--arc-text-secondary)]">Provider</label>
            <select
              value={provider}
              onChange={(e) => {
                const next = e.target.value as ProviderSpec["id"];
                setProvider(next);
                setDisplayName(
                  next === "gemini"
                    ? "Google Gemini Key"
                    : next === "openai"
                    ? "OpenAI Key"
                    : next === "anthropic"
                    ? "Anthropic Key"
                    : "Custom OpenAI-Compatible"
                );
              }}
              className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2.5 text-sm text-[var(--arc-text-primary)]"
            >
              <option value="gemini">Google Gemini (Recommended Free Tier)</option>
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic Claude</option>
              <option value="openai_compatible">OpenAI-Compatible (Groq / OpenRouter / Custom)</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-[var(--arc-text-secondary)]">Label</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2.5 text-sm text-[var(--arc-text-primary)]"
            />
          </div>
        </div>

        {provider === "openai_compatible" && (
          <div>
            <label className="mb-1.5 block text-xs text-[var(--arc-text-secondary)]">
              Base URL (e.g. https://api.groq.com/openai/v1)
            </label>
            <input
              type="url"
              required
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://api.groq.com/openai/v1"
              className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2.5 text-sm text-[var(--arc-text-primary)]"
            />
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs text-[var(--arc-text-secondary)]">API Key</label>
          <input
            type="password"
            required
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Paste your provider API key..."
            className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2.5 font-mono text-sm text-[var(--arc-text-primary)]"
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-[var(--arc-text-secondary)]">
          <input
            type="checkbox"
            checked={skipValidation}
            onChange={(e) => setSkipValidation(e.target.checked)}
            className="rounded border-white/20"
          />
          Save without immediate remote verification (useful if offline; status stays pending)
        </label>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--arc-accent-champagne)] px-5 py-2.5 text-sm font-semibold text-[#242321] disabled:opacity-60"
        >
          <Plug className="h-4 w-4" />
          {loading ? "Validating & Encrypting..." : "Connect & Verify"}
        </button>
      </form>

      {/* Connected Vault */}
      <section className="arc-glass-2 rounded-2xl p-6">
        <h2 className="mb-4 text-base font-semibold">Encrypted Provider Vault</h2>
        {connections.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 p-8 text-center text-xs text-[var(--arc-text-secondary)]">
            No provider connections saved in this workspace yet.
          </div>
        ) : (
          <div className="space-y-3">
            {connections.map((c) => (
              <div
                key={c.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-[var(--arc-text-primary)]">{c.display_name}</span>
                    <span className="rounded-full bg-[rgba(184,165,219,0.14)] px-2 py-0.5 text-[11px] uppercase text-[var(--arc-accent-lavender)]">
                      {c.provider}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${
                        c.status === "connected"
                          ? "bg-[rgba(201,184,167,0.14)] text-[var(--arc-accent-champagne)]"
                          : "bg-[rgba(184,165,219,0.14)] text-[var(--arc-accent-lavender)]"
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3" /> {c.status}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-xs text-[var(--arc-text-secondary)]">
                    Key Hint: {c.key_hint}
                    {c.base_url ? ` • ${c.base_url}` : ""}
                  </div>
                  {c.last_error && (
                    <div className="mt-1 text-xs text-[var(--arc-accent-rose)]">{c.last_error}</div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => reverify(c.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[var(--arc-text-primary)] hover:bg-white/10"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Verify
                  </button>
                  <button
                    type="button"
                    onClick={() => revoke(c.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(216,165,184,0.35)] px-3 py-1.5 text-xs text-[var(--arc-accent-rose)] hover:bg-[rgba(216,165,184,0.12)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Revoke
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Supported Capabilities Matrix */}
      {specs.length > 0 && (
        <section className="arc-glass-2 rounded-2xl p-6">
          <h2 className="mb-3 text-base font-semibold">Provider Adapter Capabilities</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {specs.map((s) => (
              <div key={s.id} className="rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-4">
                <div className="font-medium text-sm text-[var(--arc-text-primary)]">{s.name}</div>
                <p className="mt-1 text-xs text-[var(--arc-text-secondary)]">{s.description}</p>
                <div className="mt-2 flex flex-wrap gap-2 font-mono text-[11px] text-[var(--arc-text-secondary)]">
                  <span className="rounded bg-white/5 px-2 py-0.5">Default: {s.defaultModel}</span>
                  <span className="rounded bg-white/5 px-2 py-0.5">
                    Embeddings: {s.supportsEmbeddings ? "Yes" : "Lexical fallback"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

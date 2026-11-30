"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Send } from "lucide-react";
import { ArcLogo } from "@/components/brand/ArcLogo";

interface DeploymentMeta {
  slug: string;
  accessMode: "public" | "private_token";
  assistantName: string;
  assistantDescription: string;
  widgetConfig: {
    accentColor?: string;
    title?: string;
    welcomeMessage?: string;
  };
}

export default function PublicAssistantChatPage() {
  const params = useParams<{ deploymentId: string }>();
  const slug = params.deploymentId;

  const [meta, setMeta] = useState<DeploymentMeta | null>(null);
  const [loadError, setLoadError] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [messages, setMessages] = useState<Array<{ role: "user" | "assistant"; content: string }>>(
    []
  );
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState("");

  useEffect(() => {
    fetch(`/api/public/chat/${encodeURIComponent(slug)}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) setLoadError(d.error || "Assistant unavailable.");
        else setMeta(d.deployment);
      })
      .catch(() => setLoadError("Could not load assistant."));
  }, [slug]);

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || sending) return;
    const text = input.trim();
    setInput("");
    setChatError("");
    const next = [...messages, { role: "user" as const, content: text }];
    setMessages(next);
    setSending(true);
    try {
      const res = await fetch(`/api/public/chat/${encodeURIComponent(slug)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: messages,
          accessToken: accessToken || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) setChatError(data.error || "Request failed.");
      else setMessages((prev) => [...prev, { role: "assistant", content: data.reply }]);
    } catch {
      setChatError("Network error communicating with assistant.");
    } finally {
      setSending(false);
    }
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--arc-bg)] px-4 text-center">
        <ArcLogo size={36} />
        <p className="mt-6 text-sm text-[var(--arc-accent-rose)]">{loadError}</p>
        <Link href="/" className="mt-4 text-xs text-[var(--arc-accent-champagne)] hover:underline">
          Visit ARC Platform →
        </Link>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--arc-bg)] text-[var(--arc-text-primary)]">
      <header className="border-b border-white/10 bg-[var(--arc-charcoal)] px-4 py-3.5">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <div>
            <h1 className="text-base font-semibold">
              {meta?.widgetConfig?.title || meta?.assistantName || "ARC Assistant"}
            </h1>
            {meta?.assistantDescription && (
              <p className="text-xs text-[var(--arc-text-secondary)]">{meta.assistantDescription}</p>
            )}
          </div>
          <Link href="/" className="text-xs text-[var(--arc-accent-champagne)]">
            Powered by ARC
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col p-4">
        {meta?.accessMode === "private_token" && (
          <div className="mb-4 rounded-xl border border-white/15 bg-[var(--arc-charcoal)] p-3 text-xs">
            <label className="mb-1 block text-[var(--arc-text-secondary)]">Deployment Access Token</label>
            <input
              type="password"
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              placeholder="Enter private access token..."
              className="w-full rounded-lg border border-white/15 bg-[var(--arc-bg)] px-3 py-1.5 font-mono text-xs text-[var(--arc-text-primary)]"
            />
          </div>
        )}

        <div className="flex-1 space-y-3 overflow-y-auto py-3">
          {meta?.widgetConfig?.welcomeMessage && (
            <div className="max-w-[85%] rounded-2xl border border-white/10 bg-[var(--arc-charcoal)] px-4 py-3 text-sm">
              {meta.widgetConfig.welcomeMessage}
            </div>
          )}

          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-[var(--arc-accent-champagne)] font-medium text-[#242321]"
                    : "border border-white/10 bg-[var(--arc-charcoal)] text-[var(--arc-text-primary)]"
                }`}
              >
                {m.content}
              </div>
            </div>
          ))}

          {sending && <div className="text-xs text-[var(--arc-text-secondary)]">Thinking...</div>}
          {chatError && (
            <div className="rounded-xl border border-[rgba(216,165,184,0.35)] bg-[rgba(216,165,184,0.12)] p-3 text-xs text-[var(--arc-accent-rose)]">
              {chatError}
            </div>
          )}
        </div>

        <form onSubmit={sendMessage} className="mt-3 flex gap-2 border-t border-white/10 pt-4">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question..."
            className="flex-1 rounded-xl border border-white/15 bg-[var(--arc-charcoal)] px-4 py-3 text-sm text-[var(--arc-text-primary)]"
          />
          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--arc-accent-champagne)] px-5 py-3 text-sm font-semibold text-[#242321]"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </main>
    </div>
  );
}

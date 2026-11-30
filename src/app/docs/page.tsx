import React from "react";
import Link from "next/link";
import { LandingNav } from "@/components/landing/LandingNav";

export default function DocsPage() {
  const guides = [
    {
      title: "1. Connect Your First AI API Key (Beginner Guide)",
      steps: [
        "Sign in and open Integration Hub from the left sidebar.",
        "Choose Google Gemini (recommended free tier from Google AI Studio), OpenAI, or Anthropic.",
        "Paste your API key and click Connect & Verify. ARC encrypts it server-side with AES-256-GCM.",
      ],
    },
    {
      title: "2. Create an AI Assistant in AI Builder",
      steps: [
        "Open AI Builder, click New Assistant, give it a clear name and system instructions.",
        "Select your provider and model (for example Gemini 2.5 Flash).",
        "Attach a Knowledge Base from Knowledge Studio if you want document-grounded answers, then chat in the right-hand Live Preview.",
      ],
    },
    {
      title: "3. Upload Documents in Knowledge Studio",
      steps: [
        "Create a Knowledge Base (or use the Starter Handbook).",
        "Upload PDF, TXT, DOCX, or CSV files up to 10 MB.",
        "Use the Retrieval Tester to verify exactly which chunks are retrieved for any question.",
      ],
    },
    {
      title: "4. Test Internal Assistants or External AI Endpoints",
      steps: [
        "In Testing Lab, create a Test Suite targeting either an ARC Assistant or an Authorised External Endpoint.",
        "For external APIs, confirm ownership/authorisation, enter the public HTTPS URL, request JSON template (using {{input}}), and JSON response extraction path.",
        "Add test cases manually or import JSON, then click Run Campaign.",
      ],
    },
    {
      title: "5. Compare Models, Generate Quality Passports & Improve",
      steps: [
        "Open Model Arena to run the same test suite across 2 or more model configurations side-by-side.",
        "Open Quality Passports to generate a reproducible report with PDF print export and optional share link.",
        "Open Improvement Engine to inspect failed cases, approve refined instructions into a new assistant version, and re-test.",
      ],
    },
    {
      title: "6. Publish & Embed on Any Website",
      steps: [
        "Open Deployment Centre, select your assistant, set daily message limits and optional allowed domains.",
        "Click Publish Assistant to generate a public chat link and a 1-line JavaScript widget snippet.",
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--arc-bg)] text-[var(--arc-text-primary)]">
      <LandingNav />
      <main className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
        <span className="font-mono text-xs uppercase tracking-[0.18em] text-[var(--arc-accent-champagne)]">
          ARC Documentation
        </span>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">
          Founder &amp; Operator Guide
        </h1>
        <p className="mt-3 text-[var(--arc-text-secondary)]">
          Everything you need to build, ground, evaluate, improve, and deploy reliable AI—explained
          without technical jargon.
        </p>

        <div className="mt-10 space-y-6">
          {guides.map((g) => (
            <section key={g.title} className="arc-glass-2 rounded-2xl p-6">
              <h2 className="text-lg font-semibold text-[var(--arc-text-primary)]">{g.title}</h2>
              <ol className="mt-3 list-inside list-decimal space-y-2 text-sm text-[var(--arc-text-secondary)]">
                {g.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </section>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap gap-4">
          <Link
            href="/dashboard"
            className="rounded-xl bg-[var(--arc-accent-champagne)] px-5 py-2.5 text-sm font-semibold text-[#242321]"
          >
            Open Dashboard
          </Link>
          <Link
            href="/register"
            className="rounded-xl border border-white/15 px-5 py-2.5 text-sm font-medium text-[var(--arc-text-primary)]"
          >
            Create Free Account
          </Link>
        </div>
      </main>
    </div>
  );
}

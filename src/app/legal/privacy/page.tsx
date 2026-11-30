import React from "react";
import Link from "next/link";
import { LandingNav } from "@/components/landing/LandingNav";

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[var(--arc-bg)] text-[var(--arc-text-primary)]">
      <LandingNav />
      <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <div className="mb-6 rounded-xl border border-[rgba(184,165,219,0.34)] bg-[rgba(184,165,219,0.14)] px-4 py-3 text-xs text-[var(--arc-accent-lavender)]">
          LAUNCH-READY DRAFT — NOTICE: Have qualified legal counsel review and adapt this Privacy
          Policy for your jurisdiction before public commercial launch.
        </div>
        <h1 className="text-3xl font-semibold">ARC Privacy Policy (Draft)</h1>
        <p className="mt-2 text-sm text-[var(--arc-text-secondary)]">Last updated: November 2026</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-[var(--arc-text-secondary)]">
          <section>
            <h2 className="text-lg font-medium text-[var(--arc-text-primary)]">1. Data We Collect</h2>
            <p className="mt-2">
              ARC collects account details (email, name), workspace configurations, uploaded knowledge
              documents, assistant prompts, evaluation test suites, and operational audit/usage logs
              solely to provide the ARC platform.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-medium text-[var(--arc-text-primary)]">2. Bring Your Own Key (BYOK) Security</h2>
            <p className="mt-2">
              Third-party AI provider API keys submitted to Integration Hub are encrypted server-side
              using AES-256-GCM before persistence. ARC never transmits raw API keys back to
              browsers or public widgets and redacts secret patterns from logs.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-medium text-[var(--arc-text-primary)]">3. Workspace Isolation</h2>
            <p className="mt-2">
              All projects, knowledge files, conversations, test results, and Quality Passports are
              strictly scoped to their owning workspace. Public access occurs only when a user
              explicitly publishes a Deployment or toggles a Quality Passport share link.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-medium text-[var(--arc-text-primary)]">4. External Endpoint Testing</h2>
            <p className="mt-2">
              When testing external APIs in Testing Lab, ARC logs endpoint execution metadata for
              security auditing and enforces SSRF protections blocking private or local networks.
            </p>
          </section>
        </div>

        <div className="mt-10 border-t border-white/10 pt-6">
          <Link href="/" className="text-sm text-[var(--arc-accent-champagne)] hover:underline">
            ← Return to ARC Home
          </Link>
        </div>
      </main>
    </div>
  );
}

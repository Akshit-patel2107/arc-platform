import React from "react";
import Link from "next/link";
import { LandingNav } from "@/components/landing/LandingNav";

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-[var(--arc-bg)] text-[var(--arc-text-primary)]">
      <LandingNav />
      <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <div className="mb-6 rounded-xl border border-[rgba(184,165,219,0.34)] bg-[rgba(184,165,219,0.14)] px-4 py-3 text-xs text-[var(--arc-accent-lavender)]">
          LAUNCH-READY DRAFT — NOTICE: Have qualified legal counsel review these Terms of Service
          before public commercial launch.
        </div>
        <h1 className="text-3xl font-semibold">ARC Terms of Service (Draft)</h1>
        <p className="mt-2 text-sm text-[var(--arc-text-secondary)]">Last updated: November 2026</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-[var(--arc-text-secondary)]">
          <section>
            <h2 className="text-lg font-medium text-[var(--arc-text-primary)]">1. Authorised Testing Only</h2>
            <p className="mt-2">
              You may only connect and evaluate external AI endpoints that you own or have explicit
              written authorisation to test. Unauthorised penetration testing or abuse of external
              infrastructure is strictly prohibited.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-medium text-[var(--arc-text-primary)]">2. Bring Your Own Key Responsibility</h2>
            <p className="mt-2">
              You are responsible for complying with the terms of your chosen AI model providers
              (such as Google, OpenAI, or Anthropic) and any usage charges incurred on your API keys.
            </p>
          </section>
          <section>
            <h2 className="text-lg font-medium text-[var(--arc-text-primary)]">3. Quality Passport Scope</h2>
            <p className="mt-2">
              ARC Quality Passports reflect automated evaluations against the configured test suite
              at a specific timestamp (&ldquo;ARC Quality Evaluation — Based on the configured test
              suite.&rdquo;) and do not constitute formal regulatory or legal certification.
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

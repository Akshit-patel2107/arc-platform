"use client";

import React, { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Bot,
  ChevronDown,
  FlaskConical,
  Scale,
} from "lucide-react";
import { LandingNav } from "@/components/landing/LandingNav";
import { SpatialCarousel } from "@/components/landing/SpatialCarousel";
import { ArcLogo } from "@/components/brand/ArcLogo";
import { ARC_PLANS, ARC_THEME } from "@/lib/design/tokens";

const ArcHeroCore3D = dynamic(
  () => import("@/components/landing/ArcHeroCore3D").then((m) => m.ArcHeroCore3D),
  { ssr: false }
);

const EXEC_STAGES = [
  { num: "01", label: "Understanding objective", state: "completed" },
  { num: "02", label: "Building execution plan", state: "completed" },
  { num: "03", label: "Gathering information", state: "active" },
  { num: "04", label: "Analysing findings", state: "pending" },
  { num: "05", label: "Preparing deliverable", state: "pending" },
];

const AGENT_NODES = [
  { name: "Executive Agent", role: "Coordinator", accent: ARC_THEME.accents.champagne, active: true },
  { name: "Research Agent", role: "Sources & RAG", accent: ARC_THEME.accents.lavender, active: true },
  { name: "Business Agent", role: "Strategy", accent: ARC_THEME.accents.ivory, active: false },
  { name: "Finance Agent", role: "Unit Economics", accent: ARC_THEME.accents.sage, active: false },
  { name: "Marketing Agent", role: "Positioning", accent: ARC_THEME.accents.rose, active: false },
  { name: "Automation Agent", role: "Workflows", accent: ARC_THEME.accents.peach, active: false },
];

const FAQS = [
  {
    q: "How is ARC different from a normal chatbot interface?",
    a: "ARC is an execution environment. You give it an objective—such as researching competitors, grounding answers in your documents, or evaluating an external AI API—and ARC coordinates planning, specialist analysis, verification, and deployment in one unified workspace.",
  },
  {
    q: "How are my AI provider API keys protected?",
    a: "ARC uses Bring Your Own Key (BYOK). Keys are encrypted server-side with AES-256-GCM before storage and are never returned to browser code or exposed in public widgets.",
  },
  {
    q: "Can ARC test AI systems built outside of ARC?",
    a: "Yes. Testing Lab evaluates authorised external HTTP/HTTPS endpoints with custom JSON request templates, dot-path response extraction, and strict SSRF protection blocking private or local networks.",
  },
  {
    q: "Are Quality Passports official certifications?",
    a: "No. Every Quality Passport transparently displays measured test results under the label 'ARC Quality Evaluation — Based on the configured test suite.'",
  },
];

export default function LandingPage() {
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const handlePointerMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setPointer({ x, y });
  };

  return (
    <div className="min-h-screen bg-[var(--arc-bg)] text-[var(--arc-text-primary)]">
      <LandingNav />

      {/* 1. WARM ATMOSPHERIC SPATIAL HERO */}
      <section
        onMouseMove={handlePointerMove}
        className="arc-ambient-backdrop relative overflow-hidden pt-20 pb-24 sm:pt-20 sm:pb-32"
      >
        <div
          className="pointer-events-none absolute left-1/2 top-24 -translate-x-1/2 opacity-60"
          style={{
            transform: `translate(-50%, 0) perspective(1000px) rotateX(${pointer.y * -2}deg) rotateY(${pointer.x * 2}deg)`,
          }}
        >
          <ArcHeroCore3D pointerOffset={pointer} size="hero" />
        </div>

        <div className="relative z-10 mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
          >
            <div className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-[var(--arc-border)] bg-[rgba(53,49,47,0.6)] px-4 py-1.5 text-xs font-medium text-[var(--arc-accent-champagne)] backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--arc-accent-peach)]" />
              Autonomous AI Agent Platform
            </div>

            <h1 className="text-4xl font-medium tracking-[-0.03em] text-[var(--arc-text-primary)] sm:text-6xl lg:text-[66px] lg:leading-[1.04]">
              Intelligence that{" "}
              <span
                className="bg-clip-text text-transparent"
                style={{ backgroundImage: ARC_THEME.gradients.primarySoft }}
              >
                executes.
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[var(--arc-text-secondary)] sm:text-lg">
              Delegate complex research, build grounded AI agents, benchmark models side-by-side,
              prove reliability with Quality Passports, and ship inside one calm, warm workspace.
            </p>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
              <Link
                href="/register"
                className="arc-btn-primary inline-flex items-center gap-2 px-6 py-3.5 text-sm"
              >
                Enter Workspace Free
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="arc-btn-secondary inline-flex items-center gap-2 px-6 py-3.5 text-sm font-medium"
              >
                Sign In to Demo Lab
              </Link>
            </div>
          </motion.div>

          {/* Suspended Spatial Smoked-Glass Workspace Preview */}
          <motion.div
            id="workspace-preview"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.12 }}
            className="arc-glass-workspace mx-auto mt-14 max-w-4xl p-6 text-left sm:p-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--arc-border-soft)] pb-4">
              <div className="flex items-center gap-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--arc-accent-peach)]" />
                <span className="text-xs font-medium text-[var(--arc-text-primary)]">
                  ARC Execution Environment
                </span>
                <span className="rounded-full bg-[rgba(36,35,33,0.6)] px-2.5 py-0.5 text-[11px] text-[var(--arc-text-muted)]">
                  Workspace Preview
                </span>
              </div>
              <span className="text-[11px] text-[var(--arc-text-muted)]">
                Create · Ground · Verify · Improve · Deploy
              </span>
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <div className="arc-glass-1 rounded-[20px] p-4">
                  <div className="text-xs font-medium text-[var(--arc-text-muted)]">
                    Objective Input
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--arc-text-primary)]">
                    &ldquo;Research 20 competitors, compare their pricing, analyse their positioning,
                    and prepare a strategic report.&rdquo;
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--arc-border-soft)] pt-3 text-[11px] text-[var(--arc-text-muted)]">
                    <span>Executive Agent · Research Agent · Knowledge Studio</span>
                    <span className="rounded-full bg-[rgba(232,191,169,0.14)] px-2.5 py-1 font-medium text-[var(--arc-accent-peach)]">
                      Structured Execution
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {[
                    "Research a market opportunity",
                    "Build a strategic plan",
                    "Compare products",
                  ].map((s) => (
                    <div
                      key={s}
                      className="rounded-full border border-[var(--arc-border-soft)] bg-[rgba(43,41,40,0.55)] px-3 py-2 text-center text-[11px] text-[var(--arc-text-secondary)]"
                    >
                      {s}
                    </div>
                  ))}
                </div>
              </div>

              <div className="arc-glass-1 rounded-[20px] p-4 lg:col-span-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--arc-text-primary)]">
                    Execution Stages
                  </span>
                  <span className="text-[11px] text-[var(--arc-accent-champagne)]">Example Flow</span>
                </div>
                <div className="space-y-2">
                  {EXEC_STAGES.map((st) => (
                    <div
                      key={st.num}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2 text-xs ${
                        st.state === "active"
                          ? "bg-[rgba(232,191,169,0.12)] text-[var(--arc-text-primary)] ring-1 ring-[rgba(232,191,169,0.28)]"
                          : st.state === "completed"
                          ? "text-[var(--arc-text-secondary)]"
                          : "text-[var(--arc-text-disabled)]"
                      }`}
                    >
                      <span
                        className={`font-mono text-[11px] ${
                          st.state === "active"
                            ? "text-[var(--arc-accent-peach)]"
                            : st.state === "completed"
                            ? "text-[var(--arc-accent-sage)]"
                            : "text-[var(--arc-text-disabled)]"
                        }`}
                      >
                        {st.num}
                      </span>
                      <span>{st.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>

          <div className="mt-10 flex justify-center">
            <a
              href="#capabilities"
              className="inline-flex flex-col items-center gap-1 text-xs text-[var(--arc-text-muted)] hover:text-[var(--arc-text-primary)]"
            >
              <span>Explore the system</span>
              <ChevronDown className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      {/* 2. SPATIAL INTERACTIVE CAROUSEL */}
      <section id="capabilities" className="border-t border-[var(--arc-border-soft)] py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-medium text-[var(--arc-accent-champagne)]">
              Unified Architecture
            </span>
            <h2 className="mt-3 text-3xl font-medium tracking-[-0.02em] sm:text-4xl">
              One intelligent environment across the full lifecycle
            </h2>
          </div>
          <SpatialCarousel />
        </div>
      </section>

      {/* 3. SPECIALIST AGENT TILES */}
      <section id="agents" className="border-t border-[var(--arc-border-soft)] bg-[rgba(36,35,33,0.45)] py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <span className="text-xs font-medium text-[var(--arc-accent-lavender)]">
                Specialist Coordination
              </span>
              <h2 className="mt-3 text-3xl font-medium tracking-[-0.02em]">
                Coordinated agents, calm visual focus
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[var(--arc-text-secondary)]">
                ARC&apos;s Executive Agent routes objectives to focused specialists—Research,
                Business, Finance, Marketing, and Automation—illuminating only the nodes actively
                working on your task.
              </p>
              <div className="mt-6 space-y-2.5 text-xs text-[var(--arc-text-secondary)]">
                <div className="flex items-center gap-2.5 text-[var(--arc-text-primary)]">
                  <Bot className="h-4 w-4 text-[var(--arc-accent-champagne)]" />
                  <span>Customisable agent personas in AI Builder</span>
                </div>
                <div className="flex items-center gap-2.5 text-[var(--arc-text-primary)]">
                  <BookOpen className="h-4 w-4 text-[var(--arc-accent-lavender)]" />
                  <span>Grounded directly in Knowledge Studio documents</span>
                </div>
              </div>
            </div>

            <div className="arc-glass-2 rounded-[28px] p-7 lg:col-span-7">
              <div className="grid gap-3 sm:grid-cols-3">
                {AGENT_NODES.map((node) => (
                  <div
                    key={node.name}
                    className={`rounded-2xl border p-4 transition ${
                      node.active
                        ? "border-[rgba(232,226,220,0.2)] bg-[rgba(66,59,56,0.65)]"
                        : "border-[var(--arc-border-soft)] bg-[rgba(43,41,40,0.45)]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: node.active ? node.accent : "#6E6762" }}
                      />
                      <span className="text-[11px] text-[var(--arc-text-muted)]">
                        {node.active ? "Assigned" : "Standby"}
                      </span>
                    </div>
                    <div className="mt-3 text-sm font-medium text-[var(--arc-text-primary)]">
                      {node.name}
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--arc-text-muted)]">{node.role}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. EVALUATION CAPABILITIES */}
      <section id="testing-lab" className="border-t border-[var(--arc-border-soft)] py-24">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 sm:px-6 lg:grid-cols-3 lg:px-8">
          <div className="arc-glass-2 rounded-[24px] p-7">
            <FlaskConical className="h-5 w-5 text-[var(--arc-accent-sage)]" />
            <h3 className="mt-4 text-lg font-medium">Testing Lab &amp; SSRF Guard</h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--arc-text-secondary)]">
              Evaluate internal agents or authorised external REST/JSON APIs with DNS/IP SSRF
              protection, editable payload templates, and real latency tracking.
            </p>
          </div>
          <div className="arc-glass-2 rounded-[24px] p-7">
            <Scale className="h-5 w-5 text-[var(--arc-accent-lavender)]" />
            <h3 className="mt-4 text-lg font-medium">Model Arena</h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--arc-text-secondary)]">
              Benchmark Gemini, OpenAI, Anthropic, and compatible endpoints across identical test
              cases with transparent token, latency, and cost metrics.
            </p>
          </div>
          <div className="arc-glass-2 rounded-[24px] p-7">
            <BadgeCheck className="h-5 w-5 text-[var(--arc-accent-peach)]" />
            <h3 className="mt-4 text-lg font-medium">Quality Passports</h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--arc-text-secondary)]">
              Generate reproducible, versioned evaluation reports with PDF export, shareable
              verification links, and failure diagnostics.
            </p>
          </div>
        </div>
      </section>

      {/* 5. PRICING */}
      <section id="pricing" className="border-t border-[var(--arc-border-soft)] bg-[rgba(36,35,33,0.45)] py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-medium text-[var(--arc-accent-champagne)]">Plans</span>
            <h2 className="mt-3 text-3xl font-medium tracking-[-0.02em] sm:text-4xl">
              Start free with Bring Your Own Key
            </h2>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(ARC_PLANS).map(([key, plan]) => (
              <div
                key={key}
                className={`flex flex-col justify-between rounded-[24px] p-6 ${
                  key === "pro"
                    ? "arc-glass-3 border-[rgba(232,191,169,0.28)]"
                    : "arc-glass-1"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-medium text-[var(--arc-text-primary)]">
                      {plan.name}
                    </h3>
                    {key === "free" && (
                      <span className="rounded-full bg-[rgba(167,182,160,0.16)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--arc-accent-sage)]">
                        Active
                      </span>
                    )}
                  </div>
                  <div className="mt-3 text-3xl font-medium text-[var(--arc-text-primary)]">
                    {plan.priceMonthly}
                    {plan.priceMonthly !== "Custom" && (
                      <span className="text-xs font-normal text-[var(--arc-text-muted)]"> / mo</span>
                    )}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--arc-text-secondary)]">
                    {plan.tagline}
                  </p>
                  <ul className="mt-5 space-y-2 border-t border-[var(--arc-border-soft)] pt-4 text-xs text-[var(--arc-text-secondary)]">
                    <li>Projects: {plan.limits.maxProjects === -1 ? "Unlimited" : plan.limits.maxProjects}</li>
                    <li>Assistants: {plan.limits.maxAssistants === -1 ? "Unlimited" : plan.limits.maxAssistants}</li>
                    <li>Docs: {plan.limits.maxKnowledgeFiles === -1 ? "Unlimited" : plan.limits.maxKnowledgeFiles}</li>
                    <li>Runs/mo: {plan.limits.monthlyRequests === -1 ? "Custom" : plan.limits.monthlyRequests}</li>
                  </ul>
                </div>
                <Link
                  href="/register"
                  className={`mt-6 block py-2.5 text-center text-xs ${
                    key === "free" || key === "pro"
                      ? "arc-btn-primary"
                      : "arc-btn-secondary font-medium"
                  }`}
                >
                  {key === "enterprise" ? "Learn More" : "Get Started"}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. FAQ */}
      <section className="border-t border-[var(--arc-border-soft)] py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-center text-2xl font-medium tracking-tight sm:text-3xl">
            Frequently Asked Questions
          </h2>
          <div className="mt-8 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="arc-glass-1 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-medium text-[var(--arc-text-primary)]"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[var(--arc-text-muted)] transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-[var(--arc-border-soft)] px-5 py-4 text-sm leading-relaxed text-[var(--arc-text-secondary)]">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. FOOTER */}
      <footer className="border-t border-[var(--arc-border-soft)] bg-[#1D1B1A] py-12 text-xs text-[var(--arc-text-muted)]">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-8 px-4 sm:flex-row sm:px-6 lg:px-8">
          <div>
            <ArcLogo size={28} showTagline />
            <p className="mt-3 max-w-xs leading-relaxed">
              Autonomous AI creation, research grounding, evaluation, and deployment in one warm
              spatial workspace.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            <div>
              <div className="mb-2 font-medium text-[var(--arc-text-primary)]">Workspace</div>
              <ul className="space-y-1.5">
                <li><Link href="/dashboard" className="hover:text-[var(--arc-text-primary)]">AI Workspace</Link></li>
                <li><Link href="/dashboard/builder" className="hover:text-[var(--arc-text-primary)]">Agents &amp; Builder</Link></li>
                <li><Link href="/dashboard/knowledge" className="hover:text-[var(--arc-text-primary)]">Research Studio</Link></li>
                <li><Link href="/dashboard/testing" className="hover:text-[var(--arc-text-primary)]">Testing Lab</Link></li>
              </ul>
            </div>
            <div>
              <div className="mb-2 font-medium text-[var(--arc-text-primary)]">Resources</div>
              <ul className="space-y-1.5">
                <li><Link href="/docs" className="hover:text-[var(--arc-text-primary)]">Documentation</Link></li>
                <li><Link href="/login" className="hover:text-[var(--arc-text-primary)]">Sign In</Link></li>
                <li><Link href="/register" className="hover:text-[var(--arc-text-primary)]">Create Workspace</Link></li>
              </ul>
            </div>
            <div>
              <div className="mb-2 font-medium text-[var(--arc-text-primary)]">Legal (Drafts)</div>
              <ul className="space-y-1.5">
                <li><Link href="/legal/privacy" className="hover:text-[var(--arc-text-primary)]">Privacy Policy</Link></li>
                <li><Link href="/legal/terms" className="hover:text-[var(--arc-text-primary)]">Terms of Service</Link></li>
              </ul>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

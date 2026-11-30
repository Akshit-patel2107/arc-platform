"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  BadgeCheck,
  BookOpen,
  Bot,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  Maximize2,
  Plug,
  Rocket,
  Scale,
  Sparkles,
  X,
} from "lucide-react";
import { ARC_THEME } from "@/lib/design/tokens";

const MODULES = [
  {
    id: "workspace",
    title: "ARC Workspace",
    tag: "Execute",
    accent: ARC_THEME.accents.champagne,
    icon: Sparkles,
    summary:
      "Give ARC an objective and watch the Executive Agent plan work, retrieve grounded knowledge, and produce structured deliverables.",
    details: [
      "Five clear real-time execution stages tied to actual backend progress",
      "Collapsible activity stream with real citations and timing metrics",
      "Calm timeline history that opens full deliverables on click",
    ],
  },
  {
    id: "builder",
    title: "Agent & AI Builder",
    tag: "Design",
    accent: ARC_THEME.accents.lavender,
    icon: Bot,
    summary:
      "Visual 3-panel studio to craft specialist assistants, tune parameters, attach knowledge, and preview live conversations.",
    details: [
      "Instructions, model selection, knowledge grounding, and built-in tools",
      "Immutable versioning, duplicate, archive, and publish workflow",
      "Explicit validation so invalid configurations are never silently accepted",
    ],
  },
  {
    id: "knowledge",
    title: "Research & Knowledge Studio",
    tag: "Ground",
    accent: ARC_THEME.accents.peach,
    icon: BookOpen,
    summary:
      "Split document workspace supporting PDF, TXT, DOCX, and CSV extraction, chunk inspection, and vector/lexical retrieval.",
    details: [
      "Prompt-injection isolation wrapping uploaded document excerpts",
      "Live Retrieval Inspector to verify exact matching chunks and scores",
      "Transparent status reporting and one-click reprocessing",
    ],
  },
  {
    id: "testing",
    title: "ARC Testing Lab",
    tag: "Verify",
    accent: ARC_THEME.accents.sage,
    icon: FlaskConical,
    summary:
      "Evaluate ARC agents or authorised external REST/JSON endpoints using repeatable suites and SSRF-hardened execution.",
    details: [
      "Editable JSON request templates and response extraction paths",
      "Blocks private IP ranges, localhost, and cloud metadata endpoints",
      "Deterministic keyword, overlap, latency, and safety checks",
    ],
  },
  {
    id: "arena",
    title: "ARC Model Arena",
    tag: "Compare",
    accent: ARC_THEME.accents.lavender,
    icon: Scale,
    summary:
      "Compare Gemini, OpenAI, Anthropic, and compatible models side-by-side over identical evaluation suites.",
    details: [
      "Measured latency, token usage, estimated cost where known, and pass rate",
      "Inspect full raw model responses per test case",
      "Clear disclosure when provider pricing or metrics are unavailable",
    ],
  },
  {
    id: "passport",
    title: "Quality Passport",
    tag: "Prove",
    accent: ARC_THEME.accents.champagne,
    icon: BadgeCheck,
    summary:
      "Versioned, reproducible evaluation reports capturing configuration snapshots, failed-case diagnostics, and security checks.",
    details: [
      "Print/PDF export and toggleable public verification share links",
      "Automated delta comparison against previous runs on the same suite",
      "Labeled transparently: 'ARC Quality Evaluation — Based on the configured test suite.'",
    ],
  },
  {
    id: "improve",
    title: "Improvement Engine",
    tag: "Refine",
    accent: ARC_THEME.accents.peach,
    icon: Sparkles,
    summary:
      "Turns failed evaluation runs into human-approved assistant upgrades without overwriting prior versions.",
    details: [
      "Inspects missing terms, grounding gaps, latency misses, and safety flags",
      "Requires explicit approval before creating version v+1",
      "Encourages re-testing before marking an upgrade verified",
    ],
  },
  {
    id: "deploy",
    title: "Deployment Centre",
    tag: "Ship",
    accent: ARC_THEME.accents.rose,
    icon: Rocket,
    summary:
      "Publish assistants via shareable chat links or a drop-in JavaScript website widget with domain allowlists and daily limits.",
    details: [
      "Customise widget title, welcome message, and accent color",
      "Instant pause, resume, revoke, and optional private token protection",
      "Backend-proxied inference—never exposes provider secrets to browsers",
    ],
  },
  {
    id: "hub",
    title: "Integration Hub & Workspaces",
    tag: "Govern",
    accent: ARC_THEME.accents.ivory,
    icon: Plug,
    summary:
      "Encrypted Bring Your Own Key (BYOK) vault with AES-256-GCM, role-based workspace isolation, and full audit logs.",
    details: [
      "Supports Gemini, OpenAI, Anthropic, and OpenAI-compatible APIs",
      "Owner, Admin, Developer, Member, and Viewer workspace permissions",
      "Usage metering and audit trails per workspace",
    ],
  },
];

export function SpatialCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  const prev = () => setActiveIndex((i) => (i - 1 + MODULES.length) % MODULES.length);
  const next = () => setActiveIndex((i) => (i + 1) % MODULES.length);

  const activeModule = MODULES[activeIndex];
  const expandedModule = MODULES.find((m) => m.id === expandedId) ?? null;

  return (
    <div
      className="relative mx-auto max-w-6xl py-6"
      onTouchStart={(e) => setTouchStartX(e.touches[0]?.clientX ?? null)}
      onTouchEnd={(e) => {
        if (touchStartX === null) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartX;
        const diff = endX - touchStartX;
        if (diff > 45) prev();
        else if (diff < -45) next();
        setTouchStartX(null);
      }}
    >
      <div className="relative flex h-[370px] items-center justify-center overflow-hidden sm:h-[400px]">
        {MODULES.map((mod, idx) => {
          let offset = idx - activeIndex;
          if (offset > MODULES.length / 2) offset -= MODULES.length;
          if (offset < -MODULES.length / 2) offset += MODULES.length;

          const abs = Math.abs(offset);
          if (abs > 2) return null;

          const Icon = mod.icon;
          const isActive = offset === 0;

          return (
            <motion.div
              key={mod.id}
              initial={false}
              animate={{
                x: offset * 255,
                scale: isActive ? 1 : abs === 1 ? 0.85 : 0.72,
                rotateY: offset * -12,
                opacity: isActive ? 1 : abs === 1 ? 0.65 : 0.3,
                zIndex: 10 - abs,
              }}
              transition={{ type: "spring", stiffness: 230, damping: 26 }}
              onClick={() => (isActive ? setExpandedId(mod.id) : setActiveIndex(idx))}
              className={`arc-glass-2 absolute w-[290px] cursor-pointer rounded-[24px] p-6 transition-colors sm:w-[360px] ${
                isActive ? "border-[rgba(232,226,220,0.2)]" : "border-[var(--arc-border-soft)]"
              }`}
              style={{ transformStyle: "preserve-3d" }}
            >
              <div className="mb-4 flex items-center justify-between">
                <span
                  className="inline-flex items-center gap-2 rounded-full border border-[var(--arc-border)] bg-[rgba(36,35,33,0.58)] px-3 py-1 text-[11px] font-medium"
                  style={{ color: mod.accent }}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {mod.tag}
                </span>
                {isActive && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedId(mod.id);
                    }}
                    className="rounded-xl p-1.5 text-[var(--arc-text-muted)] hover:bg-[rgba(232,226,220,0.08)] hover:text-[var(--arc-text-primary)]"
                    aria-label={`Expand ${mod.title}`}
                  >
                    <Maximize2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              <h3 className="mb-2 text-lg font-medium text-[var(--arc-text-primary)]">{mod.title}</h3>
              <p className="mb-5 text-sm leading-relaxed text-[var(--arc-text-secondary)]">{mod.summary}</p>

              <ul className="space-y-2 border-t border-[var(--arc-border-soft)] pt-4 text-xs text-[var(--arc-text-secondary)]">
                {mod.details.slice(0, 2).map((d) => (
                  <li key={d} className="flex items-start gap-2">
                    <span
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: mod.accent }}
                    />
                    <span>{d}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={prev}
          className="arc-btn-secondary inline-flex h-10 w-10 items-center justify-center rounded-full"
          aria-label="Previous module"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2">
          {MODULES.map((m, idx) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Select ${m.title}`}
              className={`h-1.5 rounded-full transition-all ${
                idx === activeIndex
                  ? "w-7 bg-[var(--arc-accent-ivory)]"
                  : "w-2 bg-[rgba(232,226,220,0.22)] hover:bg-[rgba(232,226,220,0.38)]"
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={next}
          className="arc-btn-secondary inline-flex h-10 w-10 items-center justify-center rounded-full"
          aria-label="Next module"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-3 text-center text-xs text-[var(--arc-text-muted)]">
        Focused capability:{" "}
        <span className="font-medium text-[var(--arc-text-primary)]">{activeModule.title}</span>
      </p>

      <AnimatePresence>
        {expandedModule && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md"
            onClick={() => setExpandedId(null)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="arc-glass-3 w-full max-w-lg rounded-[28px] p-7"
            >
              <div className="mb-4 flex items-center justify-between">
                <span
                  className="rounded-full border border-[var(--arc-border)] bg-[rgba(36,35,33,0.65)] px-3 py-1 text-[11px] font-medium"
                  style={{ color: expandedModule.accent }}
                >
                  {expandedModule.tag}
                </span>
                <button
                  type="button"
                  onClick={() => setExpandedId(null)}
                  className="rounded-full p-1.5 text-[var(--arc-text-muted)] hover:bg-white/10 hover:text-white"
                  aria-label="Close modal"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <h4 className="mb-2 text-2xl font-medium text-[var(--arc-text-primary)]">
                {expandedModule.title}
              </h4>
              <p className="mb-5 text-sm leading-relaxed text-[var(--arc-text-secondary)]">
                {expandedModule.summary}
              </p>
              <div className="space-y-3 rounded-2xl border border-[var(--arc-border-soft)] bg-[rgba(36,35,33,0.6)] p-4">
                {expandedModule.details.map((item) => (
                  <div
                    key={item}
                    className="flex items-start gap-2.5 text-sm text-[var(--arc-text-primary)]"
                  >
                    <span
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: expandedModule.accent }}
                    />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

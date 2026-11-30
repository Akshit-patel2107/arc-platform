"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { ArcLogo } from "@/components/brand/ArcLogo";

const NAV_LINKS = [
  { label: "Workspace", href: "#workspace-preview" },
  { label: "Agents", href: "#agents" },
  { label: "Research", href: "#capabilities" },
  { label: "Evaluation", href: "#testing-lab" },
  { label: "Pricing", href: "#pricing" },
  { label: "Docs", href: "/docs" },
];

export function LandingNav() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 px-4 pt-4 sm:px-6 lg:px-8">
      <div className="arc-glass-pill mx-auto flex max-w-6xl items-center justify-between rounded-full px-4 py-2 sm:px-5">
        <Link href="/" className="pl-1 focus:outline-none">
          <ArcLogo size={30} />
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary navigation">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="rounded-full px-3.5 py-1.5 text-xs font-medium text-[var(--arc-text-muted)] transition hover:bg-[rgba(232,226,220,0.06)] hover:text-[var(--arc-text-primary)]"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <Link
            href="/login"
            className="arc-btn-tertiary px-3.5 py-1.5 text-xs font-medium"
          >
            Sign In
          </Link>
          <Link
            href="/register"
            className="arc-btn-primary rounded-full px-4 py-2 text-xs"
          >
            Open ARC
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="inline-flex items-center justify-center rounded-full border border-[var(--arc-border)] p-2 text-[var(--arc-text-primary)] lg:hidden"
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="arc-glass-3 mx-auto mt-2 max-w-6xl rounded-[24px] p-4 lg:hidden">
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-2xl px-3 py-2 text-sm text-[var(--arc-text-secondary)] hover:bg-[rgba(232,226,220,0.06)] hover:text-[var(--arc-text-primary)]"
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-2 flex gap-2 border-t border-[var(--arc-border-soft)] pt-3">
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="arc-btn-secondary flex-1 py-2 text-center text-xs font-medium"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                onClick={() => setMobileOpen(false)}
                className="arc-btn-primary flex-1 py-2 text-center text-xs"
              >
                Open ARC
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

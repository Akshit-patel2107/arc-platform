"use client";

import React from "react";

export function ArcPillTabs<T extends string>({
  options,
  value,
  onChange,
  className = "",
}: {
  options: Array<{ id: T; label: string; count?: number }>;
  value: T;
  onChange: (next: T) => void;
  className?: string;
}) {
  return (
    <div
      className={`arc-pill-container inline-flex max-w-full flex-wrap items-center gap-1 ${className}`}
      role="tablist"
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-200 ${
              active
                ? "arc-pill-active"
                : "text-[var(--arc-text-muted)] hover:text-[var(--arc-text-primary)]"
            }`}
          >
            {opt.label}
            {opt.count !== undefined ? ` (${opt.count})` : ""}
          </button>
        );
      })}
    </div>
  );
}

export function ArcToggle({
  checked,
  onChange,
  label,
  description,
  accent = "champagne",
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  accent?: "champagne" | "lavender" | "peach";
}) {
  const activeBg =
    accent === "lavender"
      ? "bg-[#B8A5DB]"
      : accent === "peach"
      ? "bg-[#E8BFA9]"
      : "bg-[#C9B8A7]";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-center justify-between gap-3 text-left"
    >
      <div>
        <div className="text-xs font-medium text-[var(--arc-text-primary)]">{label}</div>
        {description && (
          <div className="text-[11px] text-[var(--arc-text-muted)]">{description}</div>
        )}
      </div>
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-white/10 transition-colors duration-200 ${
          checked ? activeBg : "bg-[#35312F]"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-[#E8E2DC] shadow transition-transform duration-200 ${
            checked ? "translate-x-4.5" : "translate-x-0.5"
          }`}
        />
      </span>
    </button>
  );
}

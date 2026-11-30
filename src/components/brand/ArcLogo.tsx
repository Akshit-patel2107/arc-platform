import React from "react";

export function ArcLogo({
  size = 32,
  showWordmark = true,
  showTagline = false,
}: {
  size?: number;
  showWordmark?: boolean;
  showTagline?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="arcWarmGrad" x1="6" y1="34" x2="34" y2="6" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E8BFA9" />
            <stop offset="52%" stopColor="#B8A5DB" />
            <stop offset="100%" stopColor="#F1ECE7" />
          </linearGradient>
        </defs>
        <rect
          x="2"
          y="2"
          width="36"
          height="36"
          rx="11"
          fill="#2B2928"
          stroke="rgba(232,226,220,0.14)"
          strokeWidth="1.1"
        />
        <path
          d="M9.5 28.5C11.4 17.6 19.1 10.5 29.5 10.5"
          stroke="url(#arcWarmGrad)"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M15.2 29.5C16.7 22.6 21.8 17.3 29.5 16.5"
          stroke="#C9B8A7"
          strokeOpacity="0.52"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="29.5" cy="10.5" r="2.7" fill="#E8BFA9" />
        <circle cx="20" cy="23.5" r="1.8" fill="#F1ECE7" fillOpacity="0.88" />
      </svg>
      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span className="text-[15px] font-medium tracking-[0.2em] text-[var(--arc-text-primary)]">
            ARC
          </span>
          {showTagline && (
            <span className="mt-0.5 text-[10px] tracking-[0.04em] text-[var(--arc-text-muted)]">
              Intelligence that executes
            </span>
          )}
        </span>
      )}
    </span>
  );
}

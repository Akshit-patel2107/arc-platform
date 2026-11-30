"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, MailCheck, RefreshCw } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";

export function EmailVerificationCard() {
  const router = useRouter();
  const {
    firebaseUser,
    resendCooldown,
    resendVerificationEmail,
    refreshVerificationStatus,
    logout,
  } = useAuth();

  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  async function handleCheckVerified() {
    setChecking(true);
    setError("");
    setFeedback("");
    const res = await refreshVerificationStatus();
    setChecking(false);
    if (res.verified) {
      router.push("/dashboard");
      router.refresh();
    } else if (res.error) {
      setError(res.error);
    }
  }

  async function handleResend() {
    setResending(true);
    setError("");
    setFeedback("");
    const res = await resendVerificationEmail();
    setResending(false);
    if (res.ok) setFeedback(res.message);
    else setError(res.message);
  }

  return (
    <div className="arc-glass-workspace w-full max-w-md p-7 sm:p-8 space-y-5">
      <div className="inline-flex items-center gap-2 rounded-full border border-[var(--arc-border)] bg-[rgba(53,49,47,0.65)] px-3 py-1 text-xs font-medium text-[var(--arc-accent-champagne)]">
        <MailCheck className="h-3.5 w-3.5" />
        Email Verification Required
      </div>

      <div>
        <h1 className="text-2xl font-medium text-[var(--arc-text-primary)]">
          Verify your email address
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--arc-text-secondary)]">
          We sent a verification link to{" "}
          <span className="font-medium text-[var(--arc-text-primary)]">
            {firebaseUser?.email}
          </span>
          . Click the link in your inbox, then continue below.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-[rgba(216,165,184,0.35)] bg-[rgba(216,165,184,0.1)] px-4 py-3 text-xs text-[var(--arc-accent-rose)]">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl border border-[rgba(167,182,160,0.35)] bg-[rgba(167,182,160,0.1)] px-4 py-3 text-xs text-[var(--arc-accent-sage)]">
          {feedback}
        </div>
      )}

      <div className="space-y-2.5">
        <button
          type="button"
          onClick={handleCheckVerified}
          disabled={checking}
          className="arc-btn-primary flex w-full items-center justify-center gap-2 py-3 text-sm"
        >
          <CheckCircle2 className="h-4 w-4" />
          {checking ? "Checking verification..." : "I've verified — Continue"}
        </button>

        <button
          type="button"
          onClick={handleResend}
          disabled={resending || resendCooldown > 0}
          className="arc-btn-secondary flex w-full items-center justify-center gap-2 py-2.5 text-xs font-medium disabled:opacity-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {resendCooldown > 0
            ? `Resend available in ${resendCooldown}s`
            : resending
            ? "Sending..."
            : "Resend verification email"}
        </button>

        <button
          type="button"
          onClick={() => logout()}
          className="arc-btn-tertiary w-full py-2 text-xs"
        >
          Sign out and use a different account
        </button>
      </div>
    </div>
  );
}

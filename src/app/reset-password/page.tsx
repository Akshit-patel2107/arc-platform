"use client";

import React, { useState } from "react";
import Link from "next/link";
import { sendPasswordResetEmail } from "firebase/auth";
import { ArcLogo } from "@/components/brand/ArcLogo";
import { useAuth } from "@/components/auth/AuthProvider";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { isValidEmail, mapFirebaseAuthError } from "@/lib/firebase/errors";

export default function ResetPasswordPage() {
  const { firebaseConfigured } = useAuth();

  const [step, setStep] = useState<"request" | "confirm">("request");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [localToken, setLocalToken] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function requestReset(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!isValidEmail(email)) {
      setError("Please enter a valid email address.");
      return;
    }

    setLoading(true);
    try {
      if (firebaseConfigured) {
        const auth = getFirebaseAuth();
        if (!auth) throw new Error("Firebase is not initialized.");
        await sendPasswordResetEmail(auth, email.trim()).catch((err) => {
          // Only surface malformed email / rate limit / network errors — do not reveal user-not-found
          const code = (err as { code?: string })?.code ?? "";
          if (code !== "auth/user-not-found") {
            throw err;
          }
        });
        setMessage(
          "If an account exists for that email address, a password reset link has been sent."
        );
        setLoading(false);
        return;
      }

      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request", email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not process reset request.");
      } else {
        setMessage(data.message);
        if (data.localResetToken) {
          setLocalToken(data.localResetToken);
          setToken(data.localResetToken);
        }
        setStep("confirm");
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  async function confirmReset(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirm", token, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not update password.");
      } else {
        setMessage(data.message);
        setLocalToken("");
      }
    } catch {
      setError("Network error.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="arc-ambient-backdrop flex min-h-screen flex-col items-center justify-center bg-[var(--arc-bg)] px-4 py-12">
      <div className="mb-8">
        <Link href="/">
          <ArcLogo size={36} showTagline />
        </Link>
      </div>
      <div className="arc-glass-workspace w-full max-w-md p-7">
        <h1 className="text-2xl font-medium text-[var(--arc-text-primary)]">Reset Password</h1>
        <p className="mt-1 text-sm text-[var(--arc-text-secondary)]">
          {firebaseConfigured
            ? "Enter your email address and we will send a password recovery link if an account exists."
            : step === "request"
            ? "Enter your account email to generate a time-limited reset token."
            : "Enter your reset token and choose a new password."}
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-[rgba(216,165,184,0.35)] bg-[rgba(216,165,184,0.1)] p-3 text-xs text-[var(--arc-accent-rose)]">
            {error}
          </div>
        )}
        {message && (
          <div className="mt-4 rounded-xl border border-[rgba(167,182,160,0.35)] bg-[rgba(167,182,160,0.1)] p-3 text-xs text-[var(--arc-accent-sage)]">
            {message}
          </div>
        )}
        {localToken && (
          <div className="mt-3 rounded-xl border border-[var(--arc-border)] bg-[rgba(43,41,40,0.7)] p-3 font-mono text-xs text-[var(--arc-accent-champagne)] break-all">
            Local reset token: {localToken}
          </div>
        )}

        {firebaseConfigured || step === "request" ? (
          <form onSubmit={requestReset} className="mt-5 space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="arc-input w-full px-3.5 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={loading}
              className="arc-btn-primary w-full py-2.5 text-sm"
            >
              {loading
                ? "Sending..."
                : firebaseConfigured
                ? "Send Password Reset Email"
                : "Request Reset Token"}
            </button>
          </form>
        ) : (
          <form onSubmit={confirmReset} className="mt-5 space-y-4">
            <input
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste reset token"
              className="arc-input w-full px-3.5 py-2.5 font-mono text-xs"
            />
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
              className="arc-input w-full px-3.5 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={loading}
              className="arc-btn-primary w-full py-2.5 text-sm"
            >
              {loading ? "Updating..." : "Update Password"}
            </button>
          </form>
        )}

        <div className="mt-6 flex justify-between text-xs text-[var(--arc-text-muted)]">
          <Link href="/login" className="text-[var(--arc-accent-peach)] hover:underline">
            Back to Sign In
          </Link>
          {!firebaseConfigured && step === "request" ? (
            <button
              type="button"
              onClick={() => setStep("confirm")}
              className="hover:text-[var(--arc-text-primary)]"
            >
              Already have a token?
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Eye, EyeOff, Sparkles } from "lucide-react";
import { ArcLogo } from "@/components/brand/ArcLogo";
import { useAuth } from "@/components/auth/AuthProvider";
import { evaluatePasswordStrength, isValidEmail } from "@/lib/auth/validation";

export default function RegisterPage() {
  const router = useRouter();
  const { authReady, backendAuthenticated, refreshBackendSession } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const strength = evaluatePasswordStrength(password);

  useEffect(() => {
    if (authReady && backendAuthenticated) {
      router.replace("/dashboard");
    }
  }, [authReady, backendAuthenticated, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError("");

    if (fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (!isValidEmail(email)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!strength.valid) {
      setError(
        "Password must be at least 8 characters and include uppercase, lowercase, and a number."
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          workspaceName: workspaceName.trim() || undefined,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create account.");
        setLoading(false);
        return;
      }
      await refreshBackendSession();
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Unable to reach the server. Please try again.");
      setLoading(false);
    }
  }

  if (!authReady) {
    return (
      <div className="arc-ambient-backdrop flex min-h-screen items-center justify-center bg-[var(--arc-bg)] px-4">
        <div className="arc-glass-workspace h-[460px] w-full max-w-md animate-pulse p-8" />
      </div>
    );
  }

  return (
    <div className="arc-ambient-backdrop flex min-h-screen flex-col items-center justify-center bg-[var(--arc-bg)] px-4 py-12">
      <div className="mb-8">
        <Link href="/">
          <ArcLogo size={36} showTagline />
        </Link>
      </div>

      <div className="arc-glass-workspace w-full max-w-md p-7 sm:p-8">
        <div className="mb-6">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--arc-accent-lavender)]">
            <Sparkles className="h-3.5 w-3.5" />
            Create Free Workspace
          </div>
          <h1 className="mt-2 text-2xl font-medium text-[var(--arc-text-primary)]">
            Start executing with ARC
          </h1>
          <p className="mt-1 text-sm text-[var(--arc-text-secondary)]">
            Your agents, documents, and evaluations stay isolated inside your workspace.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-[rgba(216,165,184,0.35)] bg-[rgba(216,165,184,0.1)] px-4 py-3 text-xs text-[var(--arc-accent-rose)]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="fullName"
              className="mb-1.5 block text-xs font-medium text-[var(--arc-text-secondary)]"
            >
              Full Name
            </label>
            <input
              id="fullName"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Aarav Sharma"
              className="arc-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="email"
              className="mb-1.5 block text-xs font-medium text-[var(--arc-text-secondary)]"
            >
              Email Address
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="arc-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="workspaceName"
              className="mb-1.5 block text-xs font-medium text-[var(--arc-text-secondary)]"
            >
              Workspace Name <span className="opacity-60">(optional)</span>
            </label>
            <input
              id="workspaceName"
              type="text"
              value={workspaceName}
              onChange={(e) => setWorkspaceName(e.target.value)}
              placeholder="My AI Studio"
              className="arc-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs font-medium text-[var(--arc-text-secondary)]"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="arc-input w-full py-2.5 pr-10 pl-3.5 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute inset-y-0 right-2.5 flex items-center text-[var(--arc-text-muted)] hover:text-[var(--arc-text-primary)]"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {password.length > 0 && (
              <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[11px]">
                {[
                  { ok: strength.minLength, label: "8+ characters" },
                  { ok: strength.hasUpper, label: "Uppercase letter" },
                  { ok: strength.hasLower, label: "Lowercase letter" },
                  { ok: strength.hasNumber, label: "Number" },
                ].map((rule) => (
                  <span
                    key={rule.label}
                    className={`inline-flex items-center gap-1 ${
                      rule.ok
                        ? "text-[var(--arc-accent-sage)]"
                        : "text-[var(--arc-text-muted)]"
                    }`}
                  >
                    <Check className="h-3 w-3" />
                    {rule.label}
                  </span>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="arc-btn-primary flex w-full items-center justify-center gap-2 py-3 text-sm"
          >
            {loading ? "Creating workspace..." : "Create Free Workspace"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <p className="mt-5 text-center text-[11px] text-[var(--arc-text-muted)]">
          By creating an account, you acknowledge our{" "}
          <Link href="/legal/terms" className="underline hover:text-[var(--arc-text-primary)]">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/legal/privacy" className="underline hover:text-[var(--arc-text-primary)]">
            Privacy Policy
          </Link>
          .
        </p>

        <p className="mt-4 text-center text-xs text-[var(--arc-text-muted)]">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-[var(--arc-accent-peach)] hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Eye, EyeOff, MailCheck, Sparkles } from "lucide-react";
import { ArcLogo } from "@/components/brand/ArcLogo";
import { useAuth } from "@/components/auth/AuthProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import {
  evaluatePasswordStrength,
  isValidEmail,
  mapSupabaseAuthError,
} from "@/lib/auth/validation";

function GoogleLogoIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export default function RegisterPage() {
  const router = useRouter();
  const {
    supabaseConfigured,
    authReady,
    backendAuthenticated,
    syncSupabaseSession,
    signInWithGoogle,
    refreshBackendSession,
  } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [error, setError] = useState("");

  const strength = evaluatePasswordStrength(password);

  useEffect(() => {
    if (authReady && backendAuthenticated) {
      router.replace("/dashboard");
    }
  }, [authReady, backendAuthenticated, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading || googleLoading) return;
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
      if (supabaseConfigured) {
        const supabase = getSupabaseBrowserClient();
        if (!supabase) throw new Error("Supabase client unavailable.");

        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
            data: {
              full_name: fullName.trim(),
            },
          },
        });

        if (signUpErr) {
          setError(mapSupabaseAuthError(signUpErr));
          setLoading(false);
          return;
        }

        if (data.session) {
          const synced = await syncSupabaseSession(
            data.session,
            workspaceName.trim() || undefined
          );
          if (synced.ok) {
            router.push("/dashboard");
            router.refresh();
            return;
          }
          setError(synced.error || "Could not initialize workspace.");
          setLoading(false);
          return;
        }

        setConfirmationSent(true);
        setLoading(false);
        return;
      }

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
    } catch (err) {
      setError(mapSupabaseAuthError(err));
      setLoading(false);
    }
  }

  async function handleGoogleSignUp() {
    if (googleLoading || loading) return;
    setError("");
    setGoogleLoading(true);
    const result = await signInWithGoogle("/dashboard");
    if (!result.ok) {
      setError(result.error || "Google sign-in could not be started.");
      setGoogleLoading(false);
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

      {confirmationSent ? (
        <div className="arc-glass-workspace w-full max-w-md space-y-4 p-7 sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--arc-border)] bg-[rgba(53,49,47,0.65)] px-3 py-1 text-xs font-medium text-[var(--arc-accent-sage)]">
            <MailCheck className="h-3.5 w-3.5" />
            Check Your Inbox
          </div>
          <h1 className="text-2xl font-medium text-[var(--arc-text-primary)]">
            Confirm your email address
          </h1>
          <p className="text-sm leading-relaxed text-[var(--arc-text-secondary)]">
            We sent a confirmation link to{" "}
            <span className="font-medium text-[var(--arc-text-primary)]">{email}</span>. Click
            the link in your email to activate your ARC workspace.
          </p>
          <Link href="/login" className="arc-btn-primary block py-2.5 text-center text-xs">
            Return to Sign In
          </Link>
        </div>
      ) : (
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

          <button
            type="button"
            onClick={handleGoogleSignUp}
            disabled={googleLoading || loading}
            className="arc-btn-secondary mb-4 flex w-full items-center justify-center gap-2.5 py-2.5 text-xs font-medium disabled:opacity-55"
          >
            <GoogleLogoIcon />
            {googleLoading ? "Signing in..." : "Continue with Google"}
          </button>

          <div className="my-4 flex items-center gap-3 text-[11px] text-[var(--arc-text-muted)]">
            <span className="h-px flex-1 bg-[var(--arc-border-soft)]" />
            <span>or create with email</span>
            <span className="h-px flex-1 bg-[var(--arc-border-soft)]" />
          </div>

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
              disabled={loading || googleLoading}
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
      )}
    </div>
  );
}

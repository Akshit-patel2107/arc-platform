"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, KeyRound, Lock } from "lucide-react";
import { ArcLogo } from "@/components/brand/ArcLogo";
import { useAuth } from "@/components/auth/AuthProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { isValidEmail, mapSupabaseAuthError } from "@/lib/auth/validation";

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

export default function LoginPage() {
  const router = useRouter();
  const {
    supabaseConfigured,
    authReady,
    backendAuthenticated,
    syncSupabaseSession,
    signInWithGoogle,
    refreshBackendSession,
  } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthErr = params.get("error");
    if (oauthErr) setError(oauthErr);
  }, []);

  useEffect(() => {
    if (authReady && backendAuthenticated) {
      router.replace("/dashboard");
    }
  }, [authReady, backendAuthenticated, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading || googleLoading) return;
    setError("");

    if (!isValidEmail(email)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!password) {
      setError("Password is required.");
      return;
    }

    setLoading(true);
    try {
      if (supabaseConfigured) {
        const supabase = getSupabaseBrowserClient();
        if (!supabase) throw new Error("Supabase client unavailable.");
        const { data, error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr || !data.session) {
          setError(mapSupabaseAuthError(signInErr ?? new Error("Sign in failed.")));
          setLoading(false);
          return;
        }
        const synced = await syncSupabaseSession(data.session);
        if (!synced.ok) {
          setError(synced.error || "Unable to verify session.");
          setLoading(false);
          return;
        }
        router.push("/dashboard");
        router.refresh();
        return;
      }

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed.");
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

  async function handleGoogleSignIn() {
    if (googleLoading || loading) return;
    setError("");
    setGoogleLoading(true);
    const result = await signInWithGoogle("/dashboard");
    if (!result.ok) {
      setError(result.error || "Google sign-in could not be started.");
      setGoogleLoading(false);
    }
  }

  function fillDemoCredentials() {
    setEmail("demo@arc.local");
    setPassword("ArcDemo2026!");
  }

  if (!authReady) {
    return (
      <div className="arc-ambient-backdrop flex min-h-screen items-center justify-center bg-[var(--arc-bg)] px-4">
        <div className="arc-glass-workspace h-96 w-full max-w-md animate-pulse p-8" />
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
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--arc-accent-champagne)]">
            <Lock className="h-3.5 w-3.5" />
            Workspace Sign In
          </div>
          <h1 className="mt-2 text-2xl font-medium text-[var(--arc-text-primary)]">
            Welcome back to ARC
          </h1>
          <p className="mt-1 text-sm text-[var(--arc-text-secondary)]">
            Enter your calm, smoked-glass execution environment.
          </p>
        </div>

        {!supabaseConfigured && (
          <div className="mb-4 rounded-xl border border-[var(--arc-border)] bg-[rgba(43,41,40,0.7)] px-3.5 py-2.5 text-[11px] text-[var(--arc-text-secondary)]">
            Supabase Auth env vars are not configured in <code className="font-mono">.env.local</code>{" "}
            yet — running in local development authentication mode.{" "}
            <Link href="/docs" className="text-[var(--arc-accent-peach)] underline">
              Setup guide
            </Link>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl border border-[rgba(216,165,184,0.35)] bg-[rgba(216,165,184,0.1)] px-4 py-3 text-xs text-[var(--arc-accent-rose)]">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={googleLoading || loading}
          className="arc-btn-secondary mb-4 flex w-full items-center justify-center gap-2.5 py-2.5 text-xs font-medium disabled:opacity-55"
        >
          <GoogleLogoIcon />
          {googleLoading ? "Signing in..." : "Continue with Google"}
        </button>

        <div className="my-4 flex items-center gap-3 text-[11px] text-[var(--arc-text-muted)]">
          <span className="h-px flex-1 bg-[var(--arc-border-soft)]" />
          <span>or sign in with email</span>
          <span className="h-px flex-1 bg-[var(--arc-border-soft)]" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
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
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="password"
                className="text-xs font-medium text-[var(--arc-text-secondary)]"
              >
                Password
              </label>
              <Link
                href="/reset-password"
                className="text-xs text-[var(--arc-accent-peach)] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                required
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
          </div>

          <button
            type="submit"
            disabled={loading || googleLoading}
            className="arc-btn-primary flex w-full items-center justify-center gap-2 py-3 text-sm"
          >
            {loading ? "Signing in..." : "Sign In"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        {!supabaseConfigured && (
          <div className="arc-glass-1 mt-5 rounded-2xl p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs text-[var(--arc-text-secondary)]">
                <span className="font-medium text-[var(--arc-text-primary)]">
                  Starter Demo Lab:
                </span>{" "}
                Explore sample knowledge &amp; QA suite locally.
              </div>
              <button
                type="button"
                onClick={fillDemoCredentials}
                className="arc-btn-secondary inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium"
              >
                <KeyRound className="h-3 w-3 text-[var(--arc-accent-champagne)]" />
                Fill Demo
              </button>
            </div>
          </div>
        )}

        <p className="mt-6 text-center text-xs text-[var(--arc-text-muted)]">
          New to ARC?{" "}
          <Link
            href="/register"
            className="font-medium text-[var(--arc-accent-peach)] hover:underline"
          >
            Create a free workspace
          </Link>
        </p>
      </div>
    </div>
  );
}

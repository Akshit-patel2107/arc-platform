"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GoogleAuthProvider, signInWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { ArrowRight, Eye, EyeOff, KeyRound, Lock } from "lucide-react";
import { ArcLogo } from "@/components/brand/ArcLogo";
import { useAuth } from "@/components/auth/AuthProvider";
import { EmailVerificationCard } from "@/components/auth/EmailVerificationCard";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { isValidEmail, mapFirebaseAuthError } from "@/lib/firebase/errors";

export default function LoginPage() {
  const router = useRouter();
  const {
    firebaseConfigured,
    authReady,
    backendAuthenticated,
    verificationPending,
    syncFirebaseSession,
    refreshBackendSession,
  } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (authReady && backendAuthenticated && !verificationPending) {
      router.replace("/dashboard");
    }
  }, [authReady, backendAuthenticated, verificationPending, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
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
      if (firebaseConfigured) {
        const auth = getFirebaseAuth();
        if (!auth) throw new Error("Firebase authentication could not be initialized.");
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        const synced = await syncFirebaseSession(cred.user);
        if (!synced.ok) {
          if (!synced.needsVerification) {
            setError(synced.error || "Sign in failed.");
          }
          setLoading(false);
          return;
        }
        router.push("/dashboard");
        router.refresh();
        return;
      }

      // Local fallback when Firebase env vars are not configured yet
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
      setError(mapFirebaseAuthError(err));
      setLoading(false);
    }
  }

  async function handleGoogleSignIn() {
    setError("");
    if (!firebaseConfigured) {
      setError(
        "Google Sign-In requires Firebase credentials in .env.local. Follow the Firebase Setup Guide in Documentation."
      );
      return;
    }
    setGoogleLoading(true);
    try {
      const auth = getFirebaseAuth();
      if (!auth) throw new Error("Firebase is not initialized.");
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const cred = await signInWithPopup(auth, provider);
      const synced = await syncFirebaseSession(cred.user);
      if (!synced.ok) {
        setError(synced.error || "Could not establish workspace session.");
        setGoogleLoading(false);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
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

      {verificationPending ? (
        <EmailVerificationCard />
      ) : (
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

          {!firebaseConfigured && (
            <div className="mb-4 rounded-xl border border-[var(--arc-border)] bg-[rgba(43,41,40,0.7)] px-3.5 py-2.5 text-[11px] text-[var(--arc-text-secondary)]">
              Firebase credentials are not configured in <code className="font-mono">.env.local</code>{" "}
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
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            {googleLoading ? "Connecting Google..." : "Continue with Google"}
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

          {!firebaseConfigured && (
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
      )}
    </div>
  );
}

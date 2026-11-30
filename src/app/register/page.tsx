"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  signInWithPopup,
  updateProfile,
} from "firebase/auth";
import { ArrowRight, Check, Eye, EyeOff, Sparkles } from "lucide-react";
import { ArcLogo } from "@/components/brand/ArcLogo";
import { useAuth } from "@/components/auth/AuthProvider";
import { EmailVerificationCard } from "@/components/auth/EmailVerificationCard";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { syncFirestoreUserProfile } from "@/lib/firebase/firestore";
import {
  evaluatePasswordStrength,
  isValidEmail,
  mapFirebaseAuthError,
} from "@/lib/firebase/errors";

export default function RegisterPage() {
  const router = useRouter();
  const {
    firebaseConfigured,
    authReady,
    backendAuthenticated,
    verificationPending,
    syncFirebaseSession,
    refreshBackendSession,
  } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");

  const strength = evaluatePasswordStrength(password);

  useEffect(() => {
    if (authReady && backendAuthenticated && !verificationPending) {
      router.replace("/dashboard");
    }
  }, [authReady, backendAuthenticated, verificationPending, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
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
      if (firebaseConfigured) {
        const auth = getFirebaseAuth();
        if (!auth) throw new Error("Firebase is not initialized.");

        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: fullName.trim() }).catch(() => {});
        await syncFirestoreUserProfile(cred.user, {
          displayName: fullName.trim(),
          provider: "password",
        }).catch(() => {});
        await sendEmailVerification(cred.user).catch(() => {});

        const synced = await syncFirebaseSession(cred.user, {
          workspaceName: workspaceName.trim() || undefined,
          displayName: fullName.trim(),
        });

        if (synced.ok) {
          router.push("/dashboard");
          router.refresh();
          return;
        }
        // If verificationPending is now true, AuthProvider shows EmailVerificationCard automatically
        setLoading(false);
        return;
      }

      // Local fallback registration when Firebase is unconfigured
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
      setError(mapFirebaseAuthError(err));
      setLoading(false);
    }
  }

  async function handleGoogleSignUp() {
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
      const synced = await syncFirebaseSession(cred.user, {
        workspaceName: workspaceName.trim() || undefined,
      });
      if (!synced.ok) {
        setError(synced.error || "Could not complete Google registration.");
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

      {verificationPending ? (
        <EmailVerificationCard />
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

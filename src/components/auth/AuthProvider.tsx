"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  onAuthStateChanged,
  sendEmailVerification,
  signOut,
  type User,
} from "firebase/auth";
import {
  getFirebaseAuth,
  isEmailVerificationRequired,
  isFirebaseConfigured,
} from "@/lib/firebase/client";
import { syncFirestoreUserProfile } from "@/lib/firebase/firestore";
import { mapFirebaseAuthError } from "@/lib/firebase/errors";

interface AuthContextValue {
  firebaseConfigured: boolean;
  firebaseUser: User | null;
  authReady: boolean;
  backendAuthenticated: boolean;
  emailVerificationRequired: boolean;
  verificationPending: boolean;
  resendCooldown: number;
  syncFirebaseSession: (
    user: User,
    opts?: { workspaceName?: string; displayName?: string }
  ) => Promise<{ ok: boolean; error?: string; needsVerification?: boolean }>;
  resendVerificationEmail: () => Promise<{ ok: boolean; message: string }>;
  refreshVerificationStatus: () => Promise<{ verified: boolean; error?: string }>;
  refreshBackendSession: () => Promise<boolean>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const firebaseConfigured = isFirebaseConfigured();
  const emailVerificationRequired = isEmailVerificationRequired();

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [backendAuthenticated, setBackendAuthenticated] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const refreshBackendSession = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const ok = res.ok;
      setBackendAuthenticated(ok);
      return ok;
    } catch {
      setBackendAuthenticated(false);
      return false;
    }
  }, []);

  const syncFirebaseSession = useCallback(
    async (
      user: User,
      opts?: { workspaceName?: string; displayName?: string }
    ): Promise<{ ok: boolean; error?: string; needsVerification?: boolean }> => {
      try {
        await syncFirestoreUserProfile(user, { displayName: opts?.displayName }).catch(
          () => {}
        );

        if (emailVerificationRequired && !user.emailVerified) {
          setBackendAuthenticated(false);
          return {
            ok: false,
            needsVerification: true,
            error: "Please verify your email address to unlock your ARC workspace.",
          };
        }

        const idToken = await user.getIdToken();
        const res = await fetch("/api/auth/firebase-session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            idToken,
            workspaceName: opts?.workspaceName,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setBackendAuthenticated(false);
          return {
            ok: false,
            needsVerification: data.code === "EMAIL_NOT_VERIFIED",
            error: data.error || "Unable to verify session.",
          };
        }

        setBackendAuthenticated(true);
        return { ok: true };
      } catch (err) {
        setBackendAuthenticated(false);
        return { ok: false, error: mapFirebaseAuthError(err) };
      }
    },
    [emailVerificationRequired]
  );

  useEffect(() => {
    let active = true;

    if (!firebaseConfigured) {
      refreshBackendSession().finally(() => {
        if (active) setAuthReady(true);
      });
      return () => {
        active = false;
      };
    }

    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthReady(true);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setFirebaseUser(user);

      if (user) {
        await syncFirebaseSession(user);
      } else {
        await refreshBackendSession();
      }
      if (active) setAuthReady(true);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [firebaseConfigured, refreshBackendSession, syncFirebaseSession]);

  const resendVerificationEmail = useCallback(async () => {
    if (!firebaseUser) {
      return { ok: false, message: "No signed-in user to verify." };
    }
    if (resendCooldown > 0) {
      return {
        ok: false,
        message: `Please wait ${resendCooldown}s before resending.`,
      };
    }
    try {
      await sendEmailVerification(firebaseUser);
      setResendCooldown(60);
      return {
        ok: true,
        message: `Verification link sent to ${firebaseUser.email}. Check your inbox or spam folder.`,
      };
    } catch (err) {
      return { ok: false, message: mapFirebaseAuthError(err) };
    }
  }, [firebaseUser, resendCooldown]);

  const refreshVerificationStatus = useCallback(async () => {
    if (!firebaseUser) {
      return { verified: false, error: "Not signed in." };
    }
    try {
      await firebaseUser.reload();
      const auth = getFirebaseAuth();
      const refreshed = auth?.currentUser ?? firebaseUser;
      setFirebaseUser(refreshed);

      if (!refreshed.emailVerified) {
        return {
          verified: false,
          error: "Email is not verified yet. Click the link in your inbox, then try again.",
        };
      }

      await refreshed.getIdToken(true);
      const synced = await syncFirebaseSession(refreshed);
      return { verified: synced.ok, error: synced.error };
    } catch (err) {
      return { verified: false, error: mapFirebaseAuthError(err) };
    }
  }, [firebaseUser, syncFirebaseSession]);

  const logout = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (auth) {
      await signOut(auth).catch(() => {});
    }
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setFirebaseUser(null);
    setBackendAuthenticated(false);
  }, []);

  const verificationPending = Boolean(
    firebaseConfigured &&
      firebaseUser &&
      emailVerificationRequired &&
      !firebaseUser.emailVerified
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseConfigured,
        firebaseUser,
        authReady,
        backendAuthenticated,
        emailVerificationRequired,
        verificationPending,
        resendCooldown,
        syncFirebaseSession,
        resendVerificationEmail,
        refreshVerificationStatus,
        refreshBackendSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }
  return ctx;
}

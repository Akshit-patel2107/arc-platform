"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { isSupabaseAuthConfigured } from "@/lib/supabase/config";
import { mapSupabaseAuthError } from "@/lib/auth/validation";

interface AuthContextValue {
  supabaseConfigured: boolean;
  supabaseUser: User | null;
  authReady: boolean;
  backendAuthenticated: boolean;
  syncSupabaseSession: (
    session: Session | null,
    workspaceName?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  signInWithGoogle: (nextPath?: string) => Promise<{ ok: boolean; error?: string }>;
  refreshBackendSession: () => Promise<boolean>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const supabaseConfigured = isSupabaseAuthConfigured();

  const [supabaseUser, setSupabaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [backendAuthenticated, setBackendAuthenticated] = useState(false);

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

  const syncSupabaseSession = useCallback(
    async (
      session: Session | null,
      workspaceName?: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!session?.access_token) {
        setBackendAuthenticated(false);
        return { ok: false, error: "No active Supabase session." };
      }
      try {
        const res = await fetch("/api/auth/supabase-session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accessToken: session.access_token,
            workspaceName,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setBackendAuthenticated(false);
          return { ok: false, error: data.error || "Unable to verify session." };
        }
        setBackendAuthenticated(true);
        return { ok: true };
      } catch (err) {
        setBackendAuthenticated(false);
        return { ok: false, error: mapSupabaseAuthError(err) };
      }
    },
    []
  );

  useEffect(() => {
    let active = true;

    if (!supabaseConfigured) {
      refreshBackendSession().finally(() => {
        if (active) setAuthReady(true);
      });
      return () => {
        active = false;
      };
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSupabaseUser(data.session?.user ?? null);
      if (data.session) {
        await syncSupabaseSession(data.session);
      } else {
        await refreshBackendSession();
      }
      if (active) setAuthReady(true);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (!active) return;
        setSupabaseUser(session?.user ?? null);

        if (event === "SIGNED_OUT") {
          setBackendAuthenticated(false);
          return;
        }
        if (session && (event === "SIGNED_IN" || event === "TOKEN_REFRESHED")) {
          await syncSupabaseSession(session);
        }
      }
    );

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [supabaseConfigured, refreshBackendSession, syncSupabaseSession]);

  const signInWithGoogle = useCallback(
    async (nextPath = "/dashboard"): Promise<{ ok: boolean; error?: string }> => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        return {
          ok: false,
          error:
            "Supabase Auth is not configured in .env.local yet. See Documentation for setup steps.",
        };
      }

      try {
        const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
          nextPath
        )}`;
        const { error } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo,
            queryParams: {
              access_type: "offline",
              prompt: "select_account",
            },
          },
        });

        if (error) {
          return { ok: false, error: mapSupabaseAuthError(error) };
        }
        return { ok: true };
      } catch (err) {
        return { ok: false, error: mapSupabaseAuthError(err) };
      }
    },
    []
  );

  const logout = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setSupabaseUser(null);
    setBackendAuthenticated(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        supabaseConfigured,
        supabaseUser,
        authReady,
        backendAuthenticated,
        syncSupabaseSession,
        signInWithGoogle,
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

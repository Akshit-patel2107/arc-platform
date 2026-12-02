"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

interface AuthContextValue {
  authReady: boolean;
  backendAuthenticated: boolean;
  refreshBackendSession: () => Promise<boolean>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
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

  useEffect(() => {
    let active = true;
    refreshBackendSession().finally(() => {
      if (active) setAuthReady(true);
    });
    return () => {
      active = false;
    };
  }, [refreshBackendSession]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setBackendAuthenticated(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        backendAuthenticated,
        refreshBackendSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider />.");
  }
  return ctx;
}

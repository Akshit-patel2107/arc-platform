"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BadgeCheck,
  BookOpen,
  Bot,
  ChevronDown,
  FlaskConical,
  FolderKanban,
  Layers,
  LogOut,
  Menu,
  Plug,
  Plus,
  Rocket,
  Scale,
  Settings,
  Sparkles,
  TerminalSquare,
  X,
} from "lucide-react";
import { ArcLogo } from "@/components/brand/ArcLogo";
import { useAuth } from "@/components/auth/AuthProvider";
import type { WorkspaceRecord, WorkspaceRole } from "@/lib/db/types";

const PRIMARY_NAV = [
  { label: "Workspace", href: "/dashboard", icon: TerminalSquare },
  { label: "Agents", href: "/dashboard/builder", icon: Bot },
  { label: "Research", href: "/dashboard/knowledge", icon: BookOpen },
  { label: "Projects", href: "/dashboard/projects", icon: FolderKanban },
  { label: "Activity", href: "/dashboard/analytics", icon: Activity },
];

const SUITE_NAV = [
  { label: "Testing Lab", href: "/dashboard/testing", icon: FlaskConical, desc: "Evaluate agents & external APIs" },
  { label: "Model Arena", href: "/dashboard/arena", icon: Scale, desc: "Side-by-side model benchmarks" },
  { label: "Quality Passport", href: "/dashboard/passports", icon: BadgeCheck, desc: "Reproducible audit reports" },
  { label: "Improvement Engine", href: "/dashboard/improve", icon: Sparkles, desc: "Upgrade prompts from failures" },
  { label: "Deployment Centre", href: "/dashboard/deployments", icon: Rocket, desc: "Public links & embed widgets" },
  { label: "Integration Hub", href: "/dashboard/integrations", icon: Plug, desc: "Encrypted BYOK provider keys" },
];

export function DashboardShell({
  user,
  activeWorkspace,
  role,
  workspaces,
  children,
}: {
  user: { id: string; email: string; full_name: string };
  activeWorkspace: WorkspaceRecord;
  role: WorkspaceRole;
  workspaces: Array<WorkspaceRecord & { role: WorkspaceRole }>;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [suiteOpen, setSuiteOpen] = useState(false);
  const [wsOpen, setWsOpen] = useState(false);
  const [newWsName, setNewWsName] = useState("");
  const [creatingWs, setCreatingWs] = useState(false);

  useEffect(() => {
    setSuiteOpen(false);
    setWsOpen(false);
    setDrawerOpen(false);
  }, [pathname]);

  async function switchWorkspace(workspaceId: string) {
    setWsOpen(false);
    await fetch("/api/workspaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "switch", workspaceId }),
    });
    router.refresh();
  }

  async function createWorkspace(e: React.FormEvent) {
    e.preventDefault();
    if (!newWsName.trim()) return;
    setCreatingWs(true);
    const res = await fetch("/api/workspaces", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create", name: newWsName.trim() }),
    });
    setCreatingWs(false);
    if (res.ok) {
      setNewWsName("");
      setWsOpen(false);
      router.refresh();
    }
  }

  async function handleLogout() {
    await logout();
    router.push("/login");
    router.refresh();
  }

  const isSuiteActive = SUITE_NAV.some((item) => pathname.startsWith(item.href));

  return (
    <div className="relative min-h-screen bg-[var(--arc-bg)] text-[var(--arc-text-primary)]">
      <div className="arc-ambient-backdrop pointer-events-none fixed inset-0 z-0" aria-hidden="true" />

      {/* SMOKED-GLASS FLOATING PILL NAVIGATION */}
      <header className="sticky top-0 z-40 px-4 pt-3.5 sm:px-6 lg:px-8">
        <div className="arc-glass-pill mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-full px-3.5 py-2 sm:px-4">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex rounded-full border border-[var(--arc-border)] p-2 text-[var(--arc-text-primary)] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <Link href="/" className="pl-1 focus:outline-none">
              <ArcLogo size={28} />
            </Link>
          </div>

          {/* Centered Floating Pill Tabs */}
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary workspace navigation">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/dashboard"
                  ? pathname === "/dashboard"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-200 ${
                    active
                      ? "arc-pill-active"
                      : "text-[var(--arc-text-muted)] hover:bg-[rgba(232,226,220,0.06)] hover:text-[var(--arc-text-primary)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setSuiteOpen((v) => !v);
                  setWsOpen(false);
                }}
                className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-200 ${
                  isSuiteActive
                    ? "arc-pill-active"
                    : "text-[var(--arc-text-muted)] hover:bg-[rgba(232,226,220,0.06)] hover:text-[var(--arc-text-primary)]"
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Platform Suite</span>
                <ChevronDown className="h-3 w-3 opacity-70" />
              </button>

              {suiteOpen && (
                <div
                  onMouseLeave={() => setSuiteOpen(false)}
                  className="arc-glass-3 absolute left-1/2 mt-3 w-72 -translate-x-1/2 rounded-[22px] p-2"
                >
                  {SUITE_NAV.map((item) => {
                    const Icon = item.icon;
                    const active = pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setSuiteOpen(false)}
                        className={`flex items-start gap-3 rounded-2xl px-3 py-2.5 transition ${
                          active
                            ? "bg-[rgba(232,226,220,0.12)] text-[var(--arc-text-primary)]"
                            : "text-[var(--arc-text-secondary)] hover:bg-[rgba(232,226,220,0.06)] hover:text-[var(--arc-text-primary)]"
                        }`}
                      >
                        <Icon
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            active ? "text-[var(--arc-accent-peach)]" : "text-[var(--arc-accent-champagne)]"
                          }`}
                        />
                        <div>
                          <div className="text-xs font-medium text-[var(--arc-text-primary)]">
                            {item.label}
                          </div>
                          <div className="text-[11px] text-[var(--arc-text-muted)]">{item.desc}</div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* Compact Workspace + Account Pill Controls */}
          <div className="flex items-center gap-1.5">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setWsOpen((v) => !v);
                  setSuiteOpen(false);
                }}
                className="flex items-center gap-2 rounded-full border border-[var(--arc-border)] bg-[rgba(36,35,33,0.55)] px-3 py-1.5 text-xs transition hover:border-[rgba(232,226,220,0.2)]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--arc-accent-peach)]" />
                <span className="max-w-[100px] truncate font-medium text-[var(--arc-text-primary)] sm:max-w-[140px]">
                  {activeWorkspace.name}
                </span>
                <ChevronDown className="h-3 w-3 text-[var(--arc-text-muted)]" />
              </button>

              {wsOpen && (
                <div className="arc-glass-3 absolute right-0 mt-3 w-64 rounded-[22px] p-3">
                  <div className="mb-1.5 flex items-center justify-between px-2 text-[11px] text-[var(--arc-text-muted)]">
                    <span>Workspaces</span>
                    <span className="capitalize text-[var(--arc-accent-champagne)]">{role}</span>
                  </div>
                  <div className="max-h-40 space-y-1 overflow-y-auto">
                    {workspaces.map((ws) => (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => switchWorkspace(ws.id)}
                        className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition ${
                          ws.id === activeWorkspace.id
                            ? "bg-[rgba(232,226,220,0.12)] text-[var(--arc-text-primary)]"
                            : "text-[var(--arc-text-secondary)] hover:bg-[rgba(232,226,220,0.06)]"
                        }`}
                      >
                        <span className="truncate">{ws.name}</span>
                        <span className="text-[10px] text-[var(--arc-text-muted)]">{ws.role}</span>
                      </button>
                    ))}
                  </div>
                  <form onSubmit={createWorkspace} className="mt-2 border-t border-[var(--arc-border-soft)] pt-2">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newWsName}
                        onChange={(e) => setNewWsName(e.target.value)}
                        placeholder="New workspace..."
                        className="arc-input min-w-0 flex-1 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={creatingWs}
                        className="arc-btn-primary px-2.5 py-1.5 text-xs"
                        title="Create workspace"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>

            <Link
              href="/dashboard/settings"
              className={`rounded-full border border-[var(--arc-border)] p-2 transition hover:border-[rgba(232,226,220,0.22)] ${
                pathname.startsWith("/dashboard/settings")
                  ? "bg-[var(--arc-accent-ivory)] text-[#242321]"
                  : "text-[var(--arc-text-muted)] hover:text-[var(--arc-text-primary)]"
              }`}
              aria-label="Workspace settings"
              title={`Settings (${user.full_name || user.email})`}
            >
              <Settings className="h-3.5 w-3.5" />
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="hidden rounded-full border border-[var(--arc-border)] p-2 text-[var(--arc-text-muted)] transition hover:border-[var(--arc-accent-rose)] hover:text-[var(--arc-accent-rose)] sm:inline-flex"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="arc-glass-3 relative z-10 flex w-72 max-w-[84vw] flex-col justify-between p-5">
            <div className="space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between">
                <ArcLogo size={26} />
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-full p-1.5 text-[var(--arc-text-muted)]"
                  aria-label="Close navigation"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-1">
                <div className="px-2 pb-1 text-[11px] font-medium text-[var(--arc-text-muted)]">
                  Core
                </div>
                {PRIMARY_NAV.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/dashboard"
                      ? pathname === "/dashboard"
                      : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setDrawerOpen(false)}
                      className={`flex items-center gap-3 rounded-2xl px-3 py-2 text-xs font-medium ${
                        active
                          ? "bg-[var(--arc-accent-ivory)] text-[#242321]"
                          : "text-[var(--arc-text-secondary)] hover:bg-[rgba(232,226,220,0.06)]"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
              <div className="space-y-1 border-t border-[var(--arc-border-soft)] pt-3">
                <div className="px-2 pb-1 text-[11px] font-medium text-[var(--arc-text-muted)]">
                  Platform Suite
                </div>
                {SUITE_NAV.map((item) => {
                  const Icon = item.icon;
                  const active = pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setDrawerOpen(false)}
                      className={`flex items-center gap-3 rounded-2xl px-3 py-2 text-xs font-medium ${
                        active
                          ? "bg-[var(--arc-accent-ivory)] text-[#242321]"
                          : "text-[var(--arc-text-secondary)] hover:bg-[rgba(232,226,220,0.06)]"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-[var(--arc-border-soft)] pt-3">
              <div className="mb-2 truncate text-xs text-[var(--arc-text-muted)]">{user.email}</div>
              <button
                type="button"
                onClick={handleLogout}
                className="arc-btn-secondary flex w-full items-center justify-center gap-2 py-2 text-xs"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="relative z-10 mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-9 lg:px-8">
        {children}
      </main>
    </div>
  );
}

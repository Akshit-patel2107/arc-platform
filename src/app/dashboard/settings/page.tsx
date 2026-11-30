"use client";

import React, { useEffect, useState } from "react";
import { Building2, UserPlus, Users } from "lucide-react";

interface Member {
  id: string;
  email: string;
  full_name: string;
  role: string;
}

export default function SettingsPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [createdAt, setCreatedAt] = useState("");
  const [authProvider, setAuthProvider] = useState("password");
  const [emailVerified, setEmailVerified] = useState(true);
  const [workspaceName, setWorkspaceName] = useState("");
  const [plan, setPlan] = useState("free");
  const [role, setRole] = useState("owner");
  const [members, setMembers] = useState<Member[]>([]);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("developer");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const [meRes, memRes] = await Promise.all([
      fetch("/api/auth/me"),
      fetch("/api/workspaces/members"),
    ]);
    const meData = await meRes.json();
    const memData = await memRes.json();
    if (meData.user) {
      setFullName(meData.user.full_name || "");
      setEmail(meData.user.email || "");
      setPhotoUrl(meData.user.photo_url || null);
      setCreatedAt(meData.user.created_at || "");
      setAuthProvider(meData.user.auth_provider || "password");
      setEmailVerified(meData.user.email_verified !== 0);
    }
    if (meData.workspace) {
      setWorkspaceName(meData.workspace.name);
      setPlan(meData.workspace.plan);
    }
    setRole(meData.role || "member");
    setMembers(memData.members ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setNotice("");
    await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName, onboardingCompleted: true }),
    });
    setNotice("Profile updated.");
  }

  async function addMember(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    const res = await fetch("/api/workspaces/members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "Could not update member.");
    else {
      setInviteEmail("");
      setNotice("Workspace member added/updated.");
      load();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <span className="font-mono text-xs text-[var(--arc-accent-champagne)]">WORKSPACE &amp; PROFILE</span>
        <h1 className="mt-1 text-2xl font-semibold">Settings &amp; Access Control</h1>
      </div>

      {error && (
        <div className="rounded-xl border border-[rgba(216,165,184,0.35)] bg-[rgba(216,165,184,0.12)] p-3 text-xs text-[var(--arc-accent-rose)]">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-[rgba(201,184,167,0.34)] bg-[rgba(201,184,167,0.14)] p-3 text-xs text-[var(--arc-accent-champagne)]">
          {notice}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={saveProfile} className="arc-glass-2 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-semibold">Your Profile</h2>
          <div>
            <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2 text-sm text-[var(--arc-text-primary)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">Email</label>
            <input
              type="email"
              disabled
              value={email}
              className="w-full rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] px-3.5 py-2 text-sm text-[var(--arc-text-secondary)]"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-[var(--arc-accent-champagne)] px-5 py-2 text-xs font-semibold text-[#242321]"
          >
            Save Profile
          </button>
        </form>

        <section className="arc-glass-2 rounded-2xl p-6 space-y-3">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Building2 className="h-4 w-4 text-[var(--arc-accent-champagne)]" /> Active Workspace Summary
          </h2>
          <div className="rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-4 text-xs space-y-1.5">
            <div>
              Workspace: <strong className="text-[var(--arc-text-primary)]">{workspaceName}</strong>
            </div>
            <div>
              Your Role: <strong className="capitalize text-[var(--arc-accent-champagne)]">{role}</strong>
            </div>
            <div>
              Plan Tier: <strong className="uppercase text-[var(--arc-accent-lavender)]">{plan}</strong> (BYOK enabled)
            </div>
            <div>
              Authentication: <strong className="capitalize text-[var(--arc-text-primary)]">{authProvider}</strong>{" "}
              <span className="ml-1 rounded-full bg-[rgba(167,182,160,0.16)] px-2 py-0.5 text-[10px] text-[var(--arc-accent-sage)]">
                {emailVerified ? "Verified" : "Unverified"}
              </span>
            </div>
            {createdAt && (
              <div>
                Account Created: <span className="font-mono text-[var(--arc-text-primary)]">{createdAt.slice(0, 10)}</span>
              </div>
            )}
            {photoUrl && (
              <div className="flex items-center gap-2 pt-1">
                <img src={photoUrl} alt="Profile avatar" className="h-7 w-7 rounded-full border border-[var(--arc-border)]" />
                <span className="text-[11px] text-[var(--arc-text-muted)]">Synced Google profile avatar</span>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Team Members */}
      <section className="arc-glass-2 rounded-2xl p-6 space-y-4">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Users className="h-4 w-4 text-[var(--arc-accent-lavender)]" /> Workspace Members &amp; Roles
        </h2>

        {(role === "owner" || role === "admin") && (
          <form onSubmit={addMember} className="grid gap-3 sm:grid-cols-3">
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Registered user email..."
              className="rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2 text-xs text-[var(--arc-text-primary)]"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2 text-xs text-[var(--arc-text-primary)]"
            >
              <option value="admin">Admin</option>
              <option value="developer">Developer</option>
              <option value="member">Member</option>
              <option value="viewer">Viewer</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--arc-accent-lavender)] px-4 py-2 text-xs font-semibold text-white"
            >
              <UserPlus className="h-3.5 w-3.5" /> Add / Update Role
            </button>
          </form>
        )}

        <div className="space-y-2">
          {members.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] px-4 py-3 text-xs"
            >
              <div>
                <div className="font-medium text-[var(--arc-text-primary)]">{m.full_name || m.email}</div>
                <div className="text-[var(--arc-text-secondary)]">{m.email}</div>
              </div>
              <span className="rounded-full bg-[rgba(201,184,167,0.14)] px-3 py-1 font-mono text-[11px] uppercase text-[var(--arc-accent-champagne)]">
                {m.role}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { FolderKanban, Plus, Trash2 } from "lucide-react";

interface ProjectItem {
  id: string;
  name: string;
  description: string;
  project_type: "assistant" | "evaluation" | "hybrid";
  assistant_count: number;
  suite_count: number;
  updated_at: string;
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [projectType, setProjectType] = useState<"assistant" | "evaluation" | "hybrid">("hybrid");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const res = await fetch("/api/projects");
    const data = await res.json();
    setProjects(data.projects ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, description, projectType }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not create project.");
      return;
    }
    setName("");
    setDescription("");
    load();
  }

  async function deleteProject(id: string) {
    await fetch(`/api/projects?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <span className="font-mono text-xs text-[var(--arc-accent-champagne)]">ARC WORKSPACE</span>
        <h1 className="mt-1 text-2xl font-semibold">My Projects</h1>
        <p className="mt-1 text-sm text-[var(--arc-text-secondary)]">
          Organise assistants, knowledge bases, and evaluation suites into clean projects.
        </p>
      </div>

      <form onSubmit={createProject} className="arc-glass-2 rounded-2xl p-6 space-y-4">
        <h2 className="text-sm font-semibold">Create New Project</h2>
        {error && (
          <div className="rounded-xl border border-[rgba(216,165,184,0.35)] bg-[rgba(216,165,184,0.12)] p-3 text-xs text-[var(--arc-accent-rose)]">
            {error}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Project name (e.g. Support Copilot QA)"
            className="rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2.5 text-sm text-[var(--arc-text-primary)]"
          />
          <select
            value={projectType}
            onChange={(e) =>
              setProjectType(e.target.value as "assistant" | "evaluation" | "hybrid")
            }
            className="rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2.5 text-sm text-[var(--arc-text-primary)]"
          >
            <option value="hybrid">Build &amp; Evaluate (Hybrid)</option>
            <option value="assistant">AI Assistant Only</option>
            <option value="evaluation">External AI Testing Only</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--arc-accent-champagne)] px-4 py-2.5 text-sm font-semibold text-[#242321]"
          >
            <Plus className="h-4 w-4" /> Create Project
          </button>
        </div>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short description of goals or target application..."
          className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2.5 text-sm text-[var(--arc-text-primary)]"
        />
      </form>

      {loading ? (
        <div className="h-32 animate-pulse rounded-2xl bg-white/5" />
      ) : projects.length === 0 ? (
        <div className="arc-glass-2 rounded-2xl p-10 text-center text-sm text-[var(--arc-text-secondary)]">
          No projects yet. Create one above to start structuring your AI lifecycle.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <div key={p.id} className="arc-glass-2 flex flex-col justify-between rounded-2xl p-5">
              <div>
                <div className="flex items-start justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(201,184,167,0.14)] px-2.5 py-0.5 text-[11px] font-medium capitalize text-[var(--arc-accent-champagne)]">
                    <FolderKanban className="h-3 w-3" /> {p.project_type}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteProject(p.id)}
                    className="rounded-lg p-1 text-[var(--arc-text-secondary)] hover:bg-white/10 hover:text-[var(--arc-accent-rose)]"
                    aria-label={`Delete ${p.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <h3 className="mt-3 text-base font-semibold text-[var(--arc-text-primary)]">{p.name}</h3>
                <p className="mt-1 text-xs text-[var(--arc-text-secondary)]">
                  {p.description || "No description provided."}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-[var(--arc-text-secondary)]">
                <span>{p.assistant_count} assistants</span>
                <span>{p.suite_count} test suites</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

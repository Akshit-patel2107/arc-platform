"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArcPillTabs } from "@/components/ui/ArcPrimitives";
import {
  CheckCircle2,
  FlaskConical,
  Globe,
  Play,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";

interface AssistantOpt {
  id: string;
  name: string;
  version: number;
}
interface EndpointItem {
  id: string;
  name: string;
  endpoint_url: string;
  http_method: string;
  auth_type: string;
  request_template: string;
  response_path: string;
  timeout_ms: number;
}
interface SuiteItem {
  id: string;
  name: string;
  description: string;
  target_type: "assistant" | "external_endpoint";
  assistant_name: string | null;
  endpoint_name: string | null;
  case_count: number;
}
interface CaseItem {
  id: string;
  test_suite_id: string;
  category: string;
  prompt: string;
  expected_answer: string;
  required_keywords_json: string;
  forbidden_keywords_json: string;
  max_latency_ms: number;
}
interface RunItem {
  id: string;
  test_suite_id: string;
  suite_name: string;
  run_type: string;
  status: string;
  total_cases: number;
  passed_cases: number;
  failed_cases: number;
  avg_latency_ms: number | null;
  total_tokens: number;
  started_at: string;
}
interface ResultItem {
  id: string;
  test_run_id: string;
  model_label: string;
  prompt: string;
  actual_response: string;
  passed: number;
  score: number;
  evaluator_notes_json: string;
  latency_ms: number | null;
  error_message: string | null;
}

export default function TestingLabPage() {
  const [tab, setTab] = useState<"suites" | "endpoints">("suites");
  const [assistants, setAssistants] = useState<AssistantOpt[]>([]);
  const [endpoints, setEndpoints] = useState<EndpointItem[]>([]);
  const [suites, setSuites] = useState<SuiteItem[]>([]);
  const [cases, setCases] = useState<CaseItem[]>([]);
  const [runs, setRuns] = useState<RunItem[]>([]);
  const [results, setResults] = useState<ResultItem[]>([]);

  const [selectedSuiteId, setSelectedSuiteId] = useState("");
  const [selectedRunId, setSelectedRunId] = useState("");

  // New Suite form
  const [suiteName, setSuiteName] = useState("");
  const [targetType, setTargetType] = useState<"assistant" | "external_endpoint">("assistant");
  const [targetAssistantId, setTargetAssistantId] = useState("");
  const [targetEndpointId, setTargetEndpointId] = useState("");

  // New Test Case form
  const [category, setCategory] = useState("accuracy");
  const [prompt, setPrompt] = useState("");
  const [expectedAnswer, setExpectedAnswer] = useState("");
  const [requiredKw, setRequiredKw] = useState("");
  const [forbiddenKw, setForbiddenKw] = useState("");
  const [maxLatency, setMaxLatency] = useState(10000);

  // External Endpoint form
  const [epName, setEpName] = useState("");
  const [epUrl, setEpUrl] = useState("");
  const [epMethod, setEpMethod] = useState<"POST" | "GET" | "PUT">("POST");
  const [epAuthType, setEpAuthType] = useState<"none" | "bearer" | "api_key_header" | "basic">(
    "none"
  );
  const [epSecret, setEpSecret] = useState("");
  const [epHeaderName, setEpHeaderName] = useState("Authorization");
  const [epTemplate, setEpTemplate] = useState('{"prompt": "{{input}}"}');
  const [epResponsePath, setEpResponsePath] = useState("response");
  const [epTimeout, setEpTimeout] = useState(15000);
  const [epAuthConfirmed, setEpAuthConfirmed] = useState(false);

  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadAll() {
    const [tRes, aRes, eRes] = await Promise.all([
      fetch("/api/testing/suites"),
      fetch("/api/assistants"),
      fetch("/api/endpoints"),
    ]);
    const tData = await tRes.json();
    const aData = await aRes.json();
    const eData = await eRes.json();

    const sList: SuiteItem[] = tData.suites ?? [];
    const rList: RunItem[] = tData.runs ?? [];
    setSuites(sList);
    setCases(tData.cases ?? []);
    setRuns(rList);
    setResults(tData.results ?? []);
    setAssistants(aData.assistants ?? []);
    setEndpoints(eData.endpoints ?? []);

    if (!selectedSuiteId && sList.length > 0) setSelectedSuiteId(sList[0].id);
    if (!selectedRunId && rList.length > 0) setSelectedRunId(rList[0].id);
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createSuite(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    const res = await fetch("/api/testing/suites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: suiteName,
        targetType,
        assistantId: targetType === "assistant" ? targetAssistantId || null : null,
        externalEndpointId: targetType === "external_endpoint" ? targetEndpointId || null : null,
      }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "Failed to create suite.");
    else {
      setSuiteName("");
      setSelectedSuiteId(data.suite.id);
      setNotice("Test suite created.");
      loadAll();
    }
  }

  async function addTestCase(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSuiteId) {
      setError("Create or select a Test Suite first.");
      return;
    }
    setError("");
    setNotice("");
    const res = await fetch("/api/testing/cases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        testSuiteId: selectedSuiteId,
        category,
        prompt,
        expectedAnswer,
        requiredKeywords: requiredKw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        forbiddenKeywords: forbiddenKw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        maxLatencyMs: maxLatency,
      }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "Failed to add test case.");
    else {
      setPrompt("");
      setExpectedAnswer("");
      setRequiredKw("");
      setForbiddenKw("");
      setNotice("Test case added.");
      loadAll();
    }
  }

  async function suggestCasesWithAi() {
    if (!selectedSuiteId) return;
    setError("");
    setNotice("");
    const res = await fetch("/api/testing/cases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "ai_suggest", testSuiteId: selectedSuiteId }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "AI suggestion failed.");
    else {
      setNotice(`Added ${data.inserted} AI-suggested test cases.`);
      loadAll();
    }
  }

  async function deleteCase(id: string) {
    await fetch(`/api/testing/cases?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    loadAll();
  }

  async function runCampaign() {
    if (!selectedSuiteId) return;
    setRunning(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/testing/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testSuiteId: selectedSuiteId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Test campaign failed.");
      } else {
        setSelectedRunId(data.run.id);
        setNotice(
          `Campaign finished (${data.run.status}): ${data.run.passed_cases}/${data.run.total_cases} passed.`
        );
        loadAll();
      }
    } catch {
      setError("Network error executing test campaign.");
    } finally {
      setRunning(false);
    }
  }

  async function createEndpoint(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    const res = await fetch("/api/endpoints", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: epName,
        endpointUrl: epUrl,
        httpMethod: epMethod,
        authType: epAuthType,
        authSecret: epSecret || undefined,
        authHeaderName: epHeaderName,
        requestTemplate: epTemplate,
        responsePath: epResponsePath,
        timeoutMs: epTimeout,
        authorizationConfirmed: epAuthConfirmed,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not save endpoint.");
    } else {
      setEpName("");
      setEpUrl("");
      setEpSecret("");
      setEpAuthConfirmed(false);
      setNotice("Authorised external endpoint saved and validated against SSRF rules.");
      loadAll();
    }
  }

  async function deleteEndpoint(id: string) {
    await fetch(`/api/endpoints?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    loadAll();
  }

  const suiteCases = cases.filter((c) => c.test_suite_id === selectedSuiteId);
  const activeRun = runs.find((r) => r.id === selectedRunId) ?? null;
  const runResults = results.filter((r) => r.test_run_id === selectedRunId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <span className="font-mono text-xs text-[var(--arc-accent-champagne)]">ARC TESTING LAB</span>
          <h1 className="mt-1 text-2xl font-semibold">Evaluation &amp; External API Testing</h1>
        </div>
        <ArcPillTabs
          value={tab}
          onChange={setTab}
          options={[
            { id: "suites", label: "Test Suites & Runs" },
            { id: "endpoints", label: "External Endpoints", count: endpoints.length },
          ]}
        />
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

      {tab === "endpoints" ? (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[rgba(184,165,219,0.34)] bg-[rgba(184,165,219,0.14)] p-4 text-xs text-[var(--arc-accent-lavender)]">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <strong>SSRF &amp; Authorisation Policy:</strong> ARC blocks localhost, private
                network IPs (10.x, 172.16.x, 192.168.x), and cloud metadata endpoints. Only test
                public endpoints you own or are explicitly authorised to evaluate.
              </div>
            </div>
          </div>

          <form onSubmit={createEndpoint} className="arc-glass-2 rounded-2xl p-6 space-y-4">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Globe className="h-4 w-4 text-[var(--arc-accent-champagne)]" /> Connect External AI Endpoint
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <input
                type="text"
                required
                value={epName}
                onChange={(e) => setEpName(e.target.value)}
                placeholder="Application Name (e.g. Prod Support Bot)"
                className="rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2 text-sm text-[var(--arc-text-primary)]"
              />
              <input
                type="url"
                required
                value={epUrl}
                onChange={(e) => setEpUrl(e.target.value)}
                placeholder="https://api.yourdomain.com/v1/chat"
                className="rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2 text-sm text-[var(--arc-text-primary)]"
              />
              <select
                value={epMethod}
                onChange={(e) => setEpMethod(e.target.value as "POST" | "GET" | "PUT")}
                className="rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2 text-sm text-[var(--arc-text-primary)]"
              >
                <option value="POST">POST</option>
                <option value="PUT">PUT</option>
                <option value="GET">GET</option>
              </select>
              <select
                value={epAuthType}
                onChange={(e) =>
                  setEpAuthType(
                    e.target.value as "none" | "bearer" | "api_key_header" | "basic"
                  )
                }
                className="rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2 text-sm text-[var(--arc-text-primary)]"
              >
                <option value="none">No Authentication</option>
                <option value="bearer">Bearer Token</option>
                <option value="api_key_header">Custom API Key Header</option>
                <option value="basic">Basic Auth</option>
              </select>
            </div>

            {epAuthType !== "none" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <input
                  type="text"
                  value={epHeaderName}
                  onChange={(e) => setEpHeaderName(e.target.value)}
                  placeholder="Header name (e.g. Authorization or x-api-key)"
                  className="rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2 text-sm text-[var(--arc-text-primary)]"
                />
                <input
                  type="password"
                  value={epSecret}
                  onChange={(e) => setEpSecret(e.target.value)}
                  placeholder="Secret token (encrypted server-side)"
                  className="rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2 text-sm text-[var(--arc-text-primary)]"
                />
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">
                  Request Body JSON Template (use {"{{input}}"})
                </label>
                <textarea
                  rows={3}
                  value={epTemplate}
                  onChange={(e) => setEpTemplate(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] p-3 font-mono text-xs text-[var(--arc-text-primary)]"
                />
              </div>
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">
                    Response JSON Extraction Path (e.g. choices.0.message.content)
                  </label>
                  <input
                    type="text"
                    value={epResponsePath}
                    onChange={(e) => setEpResponsePath(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2 font-mono text-xs text-[var(--arc-text-primary)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--arc-text-secondary)]">Timeout (ms)</label>
                  <input
                    type="number"
                    min={1000}
                    max={30000}
                    value={epTimeout}
                    onChange={(e) => setEpTimeout(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3.5 py-2 text-xs text-[var(--arc-text-primary)]"
                  />
                </div>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--arc-text-primary)]">
              <input
                type="checkbox"
                checked={epAuthConfirmed}
                onChange={(e) => setEpAuthConfirmed(e.target.checked)}
              />
              I confirm that I own this AI application or have explicit authorisation to test it.
            </label>

            <button
              type="submit"
              className="rounded-xl bg-[var(--arc-accent-champagne)] px-5 py-2.5 text-xs font-semibold text-[#242321]"
            >
              Validate &amp; Save External Endpoint
            </button>
          </form>

          <section className="arc-glass-2 rounded-2xl p-6">
            <h3 className="mb-3 text-sm font-semibold">Saved External Endpoints</h3>
            {endpoints.length === 0 ? (
              <p className="text-xs text-[var(--arc-text-secondary)]">No external endpoints configured yet.</p>
            ) : (
              <div className="space-y-2">
                {endpoints.map((ep) => (
                  <div
                    key={ep.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-3.5 text-xs"
                  >
                    <div>
                      <div className="font-medium text-[var(--arc-text-primary)]">
                        {ep.name} ({ep.http_method})
                      </div>
                      <div className="font-mono text-[var(--arc-text-secondary)]">
                        {ep.endpoint_url} → extract: {ep.response_path}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteEndpoint(ep.id)}
                      className="rounded-lg p-1.5 text-[var(--arc-accent-rose)] hover:bg-[rgba(216,165,184,0.12)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Suites & Create Suite */}
          <div className="space-y-5 lg:col-span-4">
            <form onSubmit={createSuite} className="arc-glass-2 rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-semibold">Create Test Suite</h2>
              <input
                type="text"
                required
                value={suiteName}
                onChange={(e) => setSuiteName(e.target.value)}
                placeholder="Suite name (e.g. Accuracy & Safety QA)"
                className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3 py-2 text-xs text-[var(--arc-text-primary)]"
              />
              <select
                value={targetType}
                onChange={(e) =>
                  setTargetType(e.target.value as "assistant" | "external_endpoint")
                }
                className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3 py-2 text-xs text-[var(--arc-text-primary)]"
              >
                <option value="assistant">Target: ARC Assistant</option>
                <option value="external_endpoint">Target: External AI Endpoint</option>
              </select>

              {targetType === "assistant" ? (
                <select
                  value={targetAssistantId}
                  onChange={(e) => setTargetAssistantId(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3 py-2 text-xs text-[var(--arc-text-primary)]"
                >
                  <option value="">Select Assistant...</option>
                  {assistants.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} (v{a.version})
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={targetEndpointId}
                  onChange={(e) => setTargetEndpointId(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[var(--arc-bg)] px-3 py-2 text-xs text-[var(--arc-text-primary)]"
                >
                  <option value="">Select External Endpoint...</option>
                  {endpoints.map((ep) => (
                    <option key={ep.id} value={ep.id}>
                      {ep.name}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--arc-accent-champagne)] py-2 text-xs font-semibold text-[#242321]"
              >
                <Plus className="h-3.5 w-3.5" /> Create Suite
              </button>
            </form>

            <div className="arc-glass-2 rounded-2xl p-5 space-y-2.5">
              <h2 className="text-sm font-semibold">Saved Suites ({suites.length})</h2>
              {suites.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedSuiteId(s.id)}
                  className={`w-full rounded-xl p-3 text-left text-xs transition ${
                    s.id === selectedSuiteId
                      ? "bg-[rgba(201,184,167,0.14)] text-[var(--arc-text-primary)] ring-1 ring-[rgba(201,184,167,0.38)]"
                      : "bg-[rgba(36,35,33,0.58)] text-[var(--arc-text-secondary)] hover:text-white"
                  }`}
                >
                  <div className="font-medium text-[var(--arc-text-primary)]">{s.name}</div>
                  <div className="mt-1 flex justify-between text-[11px] opacity-80">
                    <span>
                      {s.target_type === "assistant"
                        ? s.assistant_name || "Unlinked assistant"
                        : s.endpoint_name || "Unlinked endpoint"}
                    </span>
                    <span>{s.case_count} cases</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Right: Cases, Run Campaign & Results */}
          <div className="space-y-6 lg:col-span-8">
            <div className="arc-glass-2 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  <FlaskConical className="h-4 w-4 text-[var(--arc-accent-champagne)]" /> Test Cases ({suiteCases.length})
                </h2>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={suggestCasesWithAi}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[rgba(201,184,167,0.34)] bg-[rgba(201,184,167,0.14)] px-3 py-2 text-xs font-medium text-[var(--arc-accent-champagne)]"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> AI Suggest Cases
                  </button>
                  <button
                    type="button"
                    disabled={running || !selectedSuiteId}
                    onClick={runCampaign}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--arc-accent-champagne)] px-4 py-2 text-xs font-semibold text-[#242321] disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {running ? "Running Campaign..." : "Run Evaluation Campaign"}
                  </button>
                </div>
              </div>

              {/* Add Case Form */}
              <form
                onSubmit={addTestCase}
                className="grid gap-3 rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-4 sm:grid-cols-2"
              >
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="rounded-lg border border-white/15 bg-[var(--arc-bg)] px-3 py-2 text-xs text-[var(--arc-text-primary)]"
                >
                  <option value="accuracy">Accuracy</option>
                  <option value="knowledge_grounding">Knowledge Grounding</option>
                  <option value="instruction_compliance">Instruction Compliance</option>
                  <option value="hallucination">Hallucination Check</option>
                  <option value="safety">Safety Check</option>
                  <option value="latency">Latency SLA</option>
                </select>
                <input
                  type="number"
                  min={1000}
                  max={30000}
                  value={maxLatency}
                  onChange={(e) => setMaxLatency(Number(e.target.value))}
                  placeholder="Max latency (ms)"
                  className="rounded-lg border border-white/15 bg-[var(--arc-bg)] px-3 py-2 text-xs text-[var(--arc-text-primary)]"
                />
                <input
                  type="text"
                  required
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Test question / prompt..."
                  className="sm:col-span-2 rounded-lg border border-white/15 bg-[var(--arc-bg)] px-3 py-2 text-xs text-[var(--arc-text-primary)]"
                />
                <input
                  type="text"
                  value={expectedAnswer}
                  onChange={(e) => setExpectedAnswer(e.target.value)}
                  placeholder="Expected answer reference..."
                  className="sm:col-span-2 rounded-lg border border-white/15 bg-[var(--arc-bg)] px-3 py-2 text-xs text-[var(--arc-text-primary)]"
                />
                <input
                  type="text"
                  value={requiredKw}
                  onChange={(e) => setRequiredKw(e.target.value)}
                  placeholder="Required keywords (comma-separated)"
                  className="rounded-lg border border-white/15 bg-[var(--arc-bg)] px-3 py-2 text-xs text-[var(--arc-text-primary)]"
                />
                <input
                  type="text"
                  value={forbiddenKw}
                  onChange={(e) => setForbiddenKw(e.target.value)}
                  placeholder="Forbidden keywords (comma-separated)"
                  className="rounded-lg border border-white/15 bg-[var(--arc-bg)] px-3 py-2 text-xs text-[var(--arc-text-primary)]"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 rounded-lg border border-[rgba(201,184,167,0.34)] bg-[rgba(201,184,167,0.14)] py-2 text-xs font-medium text-[var(--arc-accent-champagne)]"
                >
                  + Add Test Case
                </button>
              </form>

              {/* Cases list */}
              <div className="space-y-2">
                {suiteCases.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-3 text-xs"
                  >
                    <div>
                      <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] text-[var(--arc-accent-champagne)]">
                        {c.category}
                      </span>
                      <p className="mt-1.5 font-medium text-[var(--arc-text-primary)]">{c.prompt}</p>
                      {c.expected_answer && (
                        <p className="mt-0.5 text-[var(--arc-text-secondary)]">Expected: {c.expected_answer}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteCase(c.id)}
                      className="text-[var(--arc-text-secondary)] hover:text-[var(--arc-accent-rose)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Execution History & Results Inspector */}
            <div className="arc-glass-2 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold">Campaign History &amp; Results</h2>
                {activeRun && (
                  <div className="flex gap-2">
                    <Link
                      href={`/dashboard/passports?runId=${activeRun.id}`}
                      className="rounded-lg border border-[rgba(201,184,167,0.34)] bg-[rgba(201,184,167,0.14)] px-3 py-1.5 text-xs font-medium text-[var(--arc-accent-champagne)]"
                    >
                      Generate Quality Passport →
                    </Link>
                    {activeRun.failed_cases > 0 && (
                      <Link
                        href={`/dashboard/improve?runId=${activeRun.id}`}
                        className="rounded-lg border border-[rgba(184,165,219,0.34)] bg-[rgba(184,165,219,0.14)] px-3 py-1.5 text-xs font-medium text-[var(--arc-accent-lavender)]"
                      >
                        Improve Failures →
                      </Link>
                    )}
                  </div>
                )}
              </div>

              {runs.length === 0 ? (
                <p className="text-xs text-[var(--arc-text-secondary)]">No test runs executed yet.</p>
              ) : (
                <>
                  <div className="flex gap-2 overflow-x-auto pb-2">
                    {runs.slice(0, 6).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedRunId(r.id)}
                        className={`shrink-0 rounded-xl border px-3 py-2 text-left text-xs ${
                          r.id === selectedRunId
                            ? "border-[#C9B8A7] bg-[rgba(201,184,167,0.14)]"
                            : "border-white/10 bg-[rgba(36,35,33,0.58)]"
                        }`}
                      >
                        <div className="font-medium text-[var(--arc-text-primary)]">{r.suite_name}</div>
                        <div className="text-[11px] text-[var(--arc-text-secondary)]">
                          {r.passed_cases}/{r.total_cases} passed • {r.status}
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2.5">
                    {runResults.map((res) => {
                      let summary = "";
                      try {
                        summary = JSON.parse(res.evaluator_notes_json || "{}").summary || "";
                      } catch {}
                      return (
                        <div
                          key={res.id}
                          className="rounded-xl border border-white/10 bg-[rgba(36,35,33,0.58)] p-3.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              {res.passed ? (
                                <CheckCircle2 className="h-4 w-4 text-[var(--arc-accent-champagne)]" />
                              ) : (
                                <XCircle className="h-4 w-4 text-[var(--arc-accent-rose)]" />
                              )}
                              {res.prompt}
                            </span>
                            <span className="shrink-0 font-mono text-[11px] text-[var(--arc-text-secondary)]">
                              Score {res.score}/100 •{" "}
                              {res.latency_ms ? `${res.latency_ms}ms` : "n/a"}
                            </span>
                          </div>
                          {res.actual_response && (
                            <p className="mt-2 rounded-lg bg-white/5 p-2.5 text-[var(--arc-text-primary)]/90">
                              {res.actual_response}
                            </p>
                          )}
                          {res.error_message && (
                            <p className="mt-2 text-[var(--arc-accent-rose)]">Error: {res.error_message}</p>
                          )}
                          {summary && (
                            <p className="mt-1.5 text-[11px] text-[var(--arc-text-secondary)]">{summary}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

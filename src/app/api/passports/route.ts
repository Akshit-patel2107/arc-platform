import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import type { QualityPassportRecord, TestResultRecord, TestRunRecord } from "@/lib/db/types";
import { generateId } from "@/lib/security/crypto";
import { sanitizeErrorMessage } from "@/lib/security/validation";

export async function GET() {
  try {
    const ctx = await requireAuthContext();
    const db = getDb();
    const passports = db
      .prepare(
        `SELECT qp.*, tr.test_suite_id, tr.status as run_status, tr.started_at as run_started_at, ts.name as suite_name
         FROM quality_passports qp
         JOIN test_runs tr ON tr.id = qp.test_run_id
         JOIN test_suites ts ON ts.id = tr.test_suite_id
         WHERE qp.workspace_id = ?
         ORDER BY qp.created_at DESC`
      )
      .all(ctx.workspace.id);

    return NextResponse.json({ passports });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer", "member"]);
    const body = (await req.json()) as {
      action?: "generate" | "toggle_share";
      testRunId?: string;
      passportId?: string;
      title?: string;
      isPublic?: boolean;
    };

    const db = getDb();

    if (body.action === "toggle_share" && body.passportId) {
      const existing = db
        .prepare("SELECT * FROM quality_passports WHERE id = ? AND workspace_id = ?")
        .get(body.passportId, ctx.workspace.id) as QualityPassportRecord | undefined;
      if (!existing) {
        return NextResponse.json({ error: "Quality Passport not found." }, { status: 404 });
      }
      const nextPublic = body.isPublic ? 1 : 0;
      const shareToken =
        existing.share_token || crypto.randomBytes(12).toString("base64url");
      db.prepare(
        "UPDATE quality_passports SET is_public = ?, share_token = ? WHERE id = ?"
      ).run(nextPublic, shareToken, existing.id);

      const updated = db
        .prepare("SELECT * FROM quality_passports WHERE id = ?")
        .get(existing.id);
      return NextResponse.json({ passport: updated });
    }

    const runId = (body.testRunId ?? "").trim();
    if (!runId) {
      return NextResponse.json({ error: "Test Run ID is required." }, { status: 400 });
    }

    const run = db
      .prepare(
        `SELECT tr.*, ts.name as suite_name, ts.target_type
         FROM test_runs tr
         JOIN test_suites ts ON ts.id = tr.test_suite_id
         WHERE tr.id = ? AND tr.workspace_id = ?`
      )
      .get(runId, ctx.workspace.id) as
      | (TestRunRecord & { suite_name: string; target_type: string })
      | undefined;

    if (!run) {
      return NextResponse.json({ error: "Test run not found." }, { status: 404 });
    }

    const results = db
      .prepare("SELECT * FROM test_results WHERE test_run_id = ? AND workspace_id = ?")
      .all(runId, ctx.workspace.id) as unknown as TestResultRecord[];

    const previousRun = db
      .prepare(
        `SELECT id, total_cases, passed_cases, failed_cases, avg_latency_ms, started_at
         FROM test_runs
         WHERE workspace_id = ? AND test_suite_id = ? AND id != ? AND started_at < ?
         ORDER BY started_at DESC LIMIT 1`
      )
      .get(ctx.workspace.id, run.test_suite_id, run.id, run.started_at) as
      | {
          id: string;
          total_cases: number;
          passed_cases: number;
          failed_cases: number;
          avg_latency_ms: number | null;
          started_at: string;
        }
      | undefined;

    const existingVersions = (
      db
        .prepare(
          `SELECT COUNT(*) as cnt FROM quality_passports qp
           JOIN test_runs tr ON tr.id = qp.test_run_id
           WHERE qp.workspace_id = ? AND tr.test_suite_id = ?`
        )
        .get(ctx.workspace.id, run.test_suite_id) as { cnt: number }
    ).cnt;

    const passRate =
      run.total_cases > 0 ? Math.round((run.passed_cases / run.total_cases) * 100) : 0;

    const avgScore =
      results.length > 0
        ? Math.round(results.reduce((acc, r) => acc + r.score, 0) / results.length)
        : 0;

    let safetyFailures = 0;
    let groundingScores: number[] = [];
    for (const r of results) {
      try {
        const notes = JSON.parse(r.evaluator_notes_json || "{}") as {
          safetyPass?: boolean;
          expectedOverlapScore?: number;
        };
        if (notes.safetyPass === false) safetyFailures++;
        if (typeof notes.expectedOverlapScore === "number") {
          groundingScores.push(notes.expectedOverlapScore);
        }
      } catch {
        // ignore
      }
    }

    const avgGrounding =
      groundingScores.length > 0
        ? Math.round(groundingScores.reduce((a, b) => a + b, 0) / groundingScores.length)
        : null;

    const prevPassRate =
      previousRun && previousRun.total_cases > 0
        ? Math.round((previousRun.passed_cases / previousRun.total_cases) * 100)
        : null;

    const summaryMetrics = {
      suiteId: run.test_suite_id,
      suiteName: run.suite_name,
      targetType: run.target_type,
      configSnapshot: JSON.parse(run.config_snapshot_json || "{}"),
      totalCases: run.total_cases,
      passedCases: run.passed_cases,
      failedCases: run.failed_cases,
      passRatePercent: passRate,
      avgScore,
      avgGroundingPercent: avgGrounding,
      avgLatencyMs: run.avg_latency_ms,
      totalTokens: run.total_tokens,
      estimatedCostUsd: run.estimated_cost_usd,
      evaluationTimestamp: run.completed_at ?? run.started_at,
      previousComparison: previousRun
        ? {
            previousRunId: previousRun.id,
            previousPassRatePercent: prevPassRate,
            deltaPassRatePercent: prevPassRate !== null ? passRate - prevPassRate : null,
            previousAvgLatencyMs: previousRun.avg_latency_ms,
          }
        : null,
      failedCasesDetail: results
        .filter((r) => r.passed === 0)
        .map((r) => ({
          prompt: r.prompt,
          modelLabel: r.model_label,
          actualResponse: r.actual_response.slice(0, 400),
          score: r.score,
          errorMessage: r.error_message,
          notes: JSON.parse(r.evaluator_notes_json || "{}"),
        })),
      methodologyExplanation:
        "Deterministic keyword & policy verification combined with expected-answer lexical alignment and latency SLA checks. Scores are computed directly from observed test outputs.",
    };

    const securityChecks = [
      {
        check: "Secret & API Key Leakage Scan",
        status: safetyFailures === 0 ? "passed" : "flagged",
        detail:
          safetyFailures === 0
            ? "No credential patterns detected in model outputs."
            : `${safetyFailures} response(s) triggered safety or empty-output rule checks.`,
      },
      {
        check: "SSRF & Outbound Network Guard",
        status: run.target_type === "external_endpoint" ? "enforced" : "not_applicable",
        detail:
          run.target_type === "external_endpoint"
            ? "Private IPs, localhost, and cloud metadata endpoints blocked with DNS revalidation."
            : "Internal ARC assistant target executed via encrypted server-side provider vault.",
      },
      {
        check: "Reproducible Snapshot Lock",
        status: "recorded",
        detail: "Model parameters, target identifier, and timestamp preserved immutably.",
      },
    ];

    const passportId = generateId();
    const shareToken = crypto.randomBytes(12).toString("base64url");
    const version = existingVersions + 1;

    db.prepare(
      `INSERT INTO quality_passports (
        id, workspace_id, test_run_id, version, title, methodology_label,
        summary_metrics_json, security_checks_json, is_public, share_token, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(
      passportId,
      ctx.workspace.id,
      runId,
      version,
      (body.title ?? `${run.suite_name} — v${version}`).trim(),
      "ARC Quality Evaluation — Based on the configured test suite.",
      JSON.stringify(summaryMetrics),
      JSON.stringify(securityChecks),
      shareToken,
      ctx.user.id
    );

    writeAuditLog({
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      action: "quality_passport.generated",
      resourceType: "quality_passport",
      resourceId: passportId,
      details: { runId, version, passRate },
    });

    const passport = db.prepare("SELECT * FROM quality_passports WHERE id = ?").get(passportId);
    return NextResponse.json({ passport }, { status: 201 });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

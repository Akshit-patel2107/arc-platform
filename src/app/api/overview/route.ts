import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { sanitizeErrorMessage } from "@/lib/security/validation";

export async function GET() {
  try {
    const ctx = await requireAuthContext();
    const db = getDb();
    const wsId = ctx.workspace.id;

    const projectsCount = (
      db.prepare("SELECT COUNT(*) as cnt FROM projects WHERE workspace_id = ? AND status = 'active'").get(wsId) as { cnt: number }
    ).cnt;

    const assistantsCount = (
      db.prepare("SELECT COUNT(*) as cnt FROM assistants WHERE workspace_id = ? AND status != 'archived'").get(wsId) as { cnt: number }
    ).cnt;

    const connectedModelsCount = (
      db.prepare("SELECT COUNT(*) as cnt FROM provider_connections WHERE workspace_id = ? AND status = 'connected'").get(wsId) as { cnt: number }
    ).cnt;

    const publishedCount = (
      db.prepare("SELECT COUNT(*) as cnt FROM deployments WHERE workspace_id = ? AND status = 'active'").get(wsId) as { cnt: number }
    ).cnt;

    const testRunsCount = (
      db.prepare("SELECT COUNT(*) as cnt FROM test_runs WHERE workspace_id = ?").get(wsId) as { cnt: number }
    ).cnt;

    const knowledgeReadyCount = (
      db.prepare("SELECT COUNT(*) as cnt FROM knowledge_files WHERE workspace_id = ? AND status = 'ready'").get(wsId) as { cnt: number }
    ).cnt;

    const usageSummary = db
      .prepare(
        `SELECT COUNT(*) as requests,
                COALESCE(SUM(input_tokens + output_tokens), 0) as total_tokens,
                COALESCE(SUM(estimated_cost_usd), 0) as total_cost_usd
         FROM usage_events
         WHERE workspace_id = ?
           AND created_at >= datetime('now', 'start of month')`
      )
      .get(wsId) as { requests: number; total_tokens: number; total_cost_usd: number };

    const recentProjects = db
      .prepare(
        `SELECT id, name, description, project_type, status, updated_at
         FROM projects WHERE workspace_id = ?
         ORDER BY updated_at DESC LIMIT 5`
      )
      .all(wsId);

    const recentRuns = db
      .prepare(
        `SELECT tr.id, tr.run_type, tr.status, tr.total_cases, tr.passed_cases, tr.failed_cases, tr.avg_latency_ms, tr.started_at, ts.name as suite_name
         FROM test_runs tr
         JOIN test_suites ts ON ts.id = tr.test_suite_id
         WHERE tr.workspace_id = ?
         ORDER BY tr.started_at DESC LIMIT 5`
      )
      .all(wsId);

    const connectedProviders = db
      .prepare(
        `SELECT id, provider, display_name, key_hint, status, last_validated_at
         FROM provider_connections
         WHERE workspace_id = ? AND status != 'revoked'
         ORDER BY updated_at DESC LIMIT 6`
      )
      .all(wsId);

    const publishedAssistants = db
      .prepare(
        `SELECT d.id, d.public_slug, d.status, d.access_mode, d.daily_message_limit, a.name as assistant_name, a.model_id
         FROM deployments d
         JOIN assistants a ON a.id = d.assistant_id
         WHERE d.workspace_id = ? AND d.status = 'active'
         ORDER BY d.updated_at DESC LIMIT 5`
      )
      .all(wsId);

    const recentActivity = db
      .prepare(
        `SELECT id, action, resource_type, resource_id, details_json, created_at
         FROM audit_logs
         WHERE workspace_id = ?
         ORDER BY created_at DESC LIMIT 8`
      )
      .all(wsId);

    return NextResponse.json({
      workspace: ctx.workspace,
      user: ctx.user,
      role: ctx.role,
      counts: {
        projects: projectsCount,
        assistants: assistantsCount,
        connectedModels: connectedModelsCount,
        publishedAssistants: publishedCount,
        testRuns: testRunsCount,
        knowledgeFilesReady: knowledgeReadyCount,
      },
      usage: {
        monthlyRequests: usageSummary.requests,
        monthlyLimit: ctx.workspace.monthly_request_limit,
        totalTokens: usageSummary.total_tokens,
        estimatedCostUsd: Number(usageSummary.total_cost_usd.toFixed(4)),
      },
      recentProjects,
      recentRuns,
      connectedProviders,
      publishedAssistants,
      recentActivity,
    });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

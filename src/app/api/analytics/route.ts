import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import { sanitizeErrorMessage } from "@/lib/security/validation";

export async function GET() {
  try {
    const ctx = await requireAuthContext();
    const db = getDb();
    const wsId = ctx.workspace.id;

    const byEventType = db
      .prepare(
        `SELECT event_type,
                COUNT(*) as requests,
                COALESCE(SUM(input_tokens), 0) as input_tokens,
                COALESCE(SUM(output_tokens), 0) as output_tokens,
                ROUND(AVG(latency_ms)) as avg_latency_ms,
                COALESCE(SUM(estimated_cost_usd), 0) as estimated_cost_usd
         FROM usage_events
         WHERE workspace_id = ?
         GROUP BY event_type`
      )
      .all(wsId);

    const byModel = db
      .prepare(
        `SELECT COALESCE(provider, 'unknown') as provider,
                COALESCE(model_id, 'unknown') as model_id,
                COUNT(*) as requests,
                COALESCE(SUM(input_tokens + output_tokens), 0) as total_tokens,
                ROUND(AVG(latency_ms)) as avg_latency_ms
         FROM usage_events
         WHERE workspace_id = ?
         GROUP BY provider, model_id`
      )
      .all(wsId);

    const recentEvents = db
      .prepare(
        `SELECT id, event_type, provider, model_id, input_tokens, output_tokens, latency_ms, estimated_cost_usd, created_at
         FROM usage_events
         WHERE workspace_id = ?
         ORDER BY created_at DESC LIMIT 30`
      )
      .all(wsId);

    const auditLogs = db
      .prepare(
        `SELECT id, action, resource_type, resource_id, details_json, created_at
         FROM audit_logs
         WHERE workspace_id = ?
         ORDER BY created_at DESC LIMIT 30`
      )
      .all(wsId);

    return NextResponse.json({
      workspace: ctx.workspace,
      byEventType,
      byModel,
      recentEvents,
      auditLogs,
    });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

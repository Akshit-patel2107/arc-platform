import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import type {
  ProviderConnectionRecord,
  ProviderType,
  TestCaseRecord,
  TestSuiteRecord,
} from "@/lib/db/types";
import { decryptSecret, generateId } from "@/lib/security/crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { sanitizeErrorMessage } from "@/lib/security/validation";
import { invokeProviderCompletion } from "@/lib/ai/providers";
import { evaluateTestResponse } from "@/lib/eval/evaluator";

interface ArenaParticipant {
  providerConnectionId: string;
  modelId: string;
  temperature?: number;
  maxTokens?: number;
}

export async function POST(req: Request) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer", "member"]);
    const rl = checkRateLimit(`arena:${ctx.workspace.id}`, 8, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Rate limit reached. Retry in ${rl.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const body = (await req.json()) as {
      testSuiteId?: string;
      systemInstructions?: string;
      participants?: ArenaParticipant[];
    };

    const suiteId = (body.testSuiteId ?? "").trim();
    const participants = body.participants ?? [];

    if (!suiteId || participants.length < 2) {
      return NextResponse.json(
        { error: "Select a test suite and at least 2 model configurations to compare." },
        { status: 400 }
      );
    }

    const db = getDb();
    const suite = db
      .prepare("SELECT * FROM test_suites WHERE id = ? AND workspace_id = ?")
      .get(suiteId, ctx.workspace.id) as TestSuiteRecord | undefined;

    if (!suite) {
      return NextResponse.json({ error: "Test suite not found." }, { status: 404 });
    }

    const cases = db
      .prepare("SELECT * FROM test_cases WHERE test_suite_id = ? AND workspace_id = ?")
      .all(suiteId, ctx.workspace.id) as unknown as TestCaseRecord[];

    if (cases.length === 0) {
      return NextResponse.json(
        { error: "Selected test suite has no test cases." },
        { status: 400 }
      );
    }

    const resolvedParticipants: Array<{
      conn: ProviderConnectionRecord;
      apiKey: string;
      modelId: string;
      temperature: number;
      maxTokens: number;
      label: string;
    }> = [];

    for (const p of participants.slice(0, 4)) {
      const conn = db
        .prepare(
          "SELECT * FROM provider_connections WHERE id = ? AND workspace_id = ? AND status != 'revoked'"
        )
        .get(p.providerConnectionId, ctx.workspace.id) as ProviderConnectionRecord | undefined;
      if (!conn) {
        return NextResponse.json(
          { error: `Provider connection '${p.providerConnectionId}' not found or revoked.` },
          { status: 400 }
        );
      }
      resolvedParticipants.push({
        conn,
        apiKey: decryptSecret(conn.encrypted_api_key),
        modelId: p.modelId,
        temperature: p.temperature ?? 0.3,
        maxTokens: p.maxTokens ?? 1024,
        label: `${conn.provider}:${p.modelId}`,
      });
    }

    const runId = generateId();
    const systemPrompt =
      (body.systemInstructions ?? "").trim() ||
      "You are a helpful, accurate AI assistant. Answer clearly and concisely.";

    db.prepare(
      `INSERT INTO test_runs (id, workspace_id, test_suite_id, run_type, status, config_snapshot_json, total_cases, created_by)
       VALUES (?, ?, ?, 'model_arena', 'running', ?, ?, ?)`
    ).run(
      runId,
      ctx.workspace.id,
      suiteId,
      JSON.stringify({
        systemInstructions: systemPrompt,
        participants: resolvedParticipants.map((p) => ({
          provider: p.conn.provider,
          displayName: p.conn.display_name,
          modelId: p.modelId,
          temperature: p.temperature,
          maxTokens: p.maxTokens,
        })),
      }),
      cases.length * resolvedParticipants.length,
      ctx.user.id
    );

    const insertResult = db.prepare(
      `INSERT INTO test_results (
        id, workspace_id, test_run_id, test_case_id, model_label, prompt,
        actual_response, passed, score, evaluator_notes_json, latency_ms,
        input_tokens, output_tokens, error_message
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const comparisonSummary: Record<
      string,
      {
        label: string;
        provider: string;
        modelId: string;
        passed: number;
        failed: number;
        avgLatencyMs: number | null;
        totalTokens: number;
        estimatedCostUsd: number | null;
        avgScore: number;
      }
    > = {};

    let totalPassed = 0;
    let totalFailed = 0;
    let totalTokensAll = 0;
    let totalCostAll = 0;
    let anyCost = false;

    for (const part of resolvedParticipants) {
      let pPassed = 0;
      let pFailed = 0;
      let pLatencySum = 0;
      let pLatencyCount = 0;
      let pTokens = 0;
      let pCost = 0;
      let pHasCost = false;
      let pScoreSum = 0;

      for (const tc of cases) {
        const reqKeywords = JSON.parse(tc.required_keywords_json || "[]") as string[];
        const forbKeywords = JSON.parse(tc.forbidden_keywords_json || "[]") as string[];

        try {
          const completion = await invokeProviderCompletion({
            provider: part.conn.provider as ProviderType,
            apiKey: part.apiKey,
            baseUrl: part.conn.base_url,
            modelId: part.modelId,
            systemInstructions: systemPrompt,
            messages: [{ role: "user", content: tc.prompt }],
            temperature: part.temperature,
            maxTokens: part.maxTokens,
          });

          db.prepare(
            `INSERT INTO usage_events (id, workspace_id, event_type, provider, model_id, input_tokens, output_tokens, latency_ms, estimated_cost_usd, metadata_json)
             VALUES (?, ?, 'model_arena', ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            generateId(),
            ctx.workspace.id,
            part.conn.provider,
            part.modelId,
            completion.inputTokens,
            completion.outputTokens,
            completion.latencyMs,
            completion.estimatedCostUsd,
            JSON.stringify({ run_id: runId })
          );

          const outcome = evaluateTestResponse({
            category: tc.category,
            prompt: tc.prompt,
            expectedAnswer: tc.expected_answer,
            requiredKeywords: reqKeywords,
            forbiddenKeywords: forbKeywords,
            evaluationCriteria: tc.evaluation_criteria,
            maxLatencyMs: tc.max_latency_ms,
            actualResponse: completion.text,
            latencyMs: completion.latencyMs,
          });

          if (outcome.passed) {
            pPassed++;
            totalPassed++;
          } else {
            pFailed++;
            totalFailed++;
          }

          pLatencySum += completion.latencyMs;
          pLatencyCount++;
          pTokens += completion.inputTokens + completion.outputTokens;
          totalTokensAll += completion.inputTokens + completion.outputTokens;
          pScoreSum += outcome.score;

          if (completion.estimatedCostUsd !== null) {
            pCost += completion.estimatedCostUsd;
            pHasCost = true;
            totalCostAll += completion.estimatedCostUsd;
            anyCost = true;
          }

          insertResult.run(
            generateId(),
            ctx.workspace.id,
            runId,
            tc.id,
            part.label,
            tc.prompt,
            completion.text,
            outcome.passed ? 1 : 0,
            outcome.score,
            JSON.stringify(outcome.notes),
            completion.latencyMs,
            completion.inputTokens,
            completion.outputTokens,
            null
          );
        } catch (err) {
          pFailed++;
          totalFailed++;
          const msg = sanitizeErrorMessage(err);
          insertResult.run(
            generateId(),
            ctx.workspace.id,
            runId,
            tc.id,
            part.label,
            tc.prompt,
            "",
            0,
            0,
            JSON.stringify({ summary: `Provider error: ${msg}` }),
            null,
            0,
            0,
            msg
          );
        }
      }

      comparisonSummary[part.label] = {
        label: part.label,
        provider: part.conn.provider,
        modelId: part.modelId,
        passed: pPassed,
        failed: pFailed,
        avgLatencyMs: pLatencyCount > 0 ? Math.round(pLatencySum / pLatencyCount) : null,
        totalTokens: pTokens,
        estimatedCostUsd: pHasCost ? Number(pCost.toFixed(6)) : null,
        avgScore: Math.round(pScoreSum / cases.length),
      };
    }

    const finalStatus = totalPassed === 0 && totalFailed > 0 ? "partial" : "completed";
    db.prepare(
      `UPDATE test_runs
       SET status = ?, passed_cases = ?, failed_cases = ?, total_tokens = ?, estimated_cost_usd = ?, completed_at = datetime('now')
       WHERE id = ?`
    ).run(
      finalStatus,
      totalPassed,
      totalFailed,
      totalTokensAll,
      anyCost ? Number(totalCostAll.toFixed(6)) : null,
      runId
    );

    writeAuditLog({
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      action: "model_arena.executed",
      resourceType: "test_run",
      resourceId: runId,
      details: { models: resolvedParticipants.map((p) => p.label) },
    });

    const results = db.prepare("SELECT * FROM test_results WHERE test_run_id = ?").all(runId);

    return NextResponse.json({
      runId,
      comparison: Object.values(comparisonSummary),
      results,
    });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

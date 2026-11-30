import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import type {
  AssistantRecord,
  ExternalEndpointRecord,
  TestCaseRecord,
  TestSuiteRecord,
} from "@/lib/db/types";
import { decryptSecret, generateId } from "@/lib/security/crypto";
import { safeExternalFetch } from "@/lib/security/ssrf";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { sanitizeErrorMessage } from "@/lib/security/validation";
import { runAssistantTurn } from "@/lib/ai/assistant-runner";
import {
  evaluateTestResponse,
  extractResponseByPath,
  renderRequestTemplate,
} from "@/lib/eval/evaluator";

export async function POST(req: Request) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer", "member"]);
    const rl = checkRateLimit(`test-run:${ctx.workspace.id}`, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Rate limit reached. Retry in ${rl.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const body = (await req.json()) as {
      testSuiteId?: string;
      runType?: "testing_lab" | "verification";
    };
    const suiteId = (body.testSuiteId ?? "").trim();
    if (!suiteId) {
      return NextResponse.json({ error: "Test suite ID is required." }, { status: 400 });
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
        { error: "Add at least one test case before running an evaluation campaign." },
        { status: 400 }
      );
    }

    let assistant: AssistantRecord | undefined;
    let endpoint: ExternalEndpointRecord | undefined;

    if (suite.target_type === "assistant") {
      if (!suite.assistant_id) {
        return NextResponse.json(
          { error: "This test suite is not linked to an assistant." },
          { status: 400 }
        );
      }
      assistant = db
        .prepare("SELECT * FROM assistants WHERE id = ? AND workspace_id = ?")
        .get(suite.assistant_id, ctx.workspace.id) as AssistantRecord | undefined;
      if (!assistant) {
        return NextResponse.json({ error: "Target assistant not found." }, { status: 404 });
      }
    } else {
      if (!suite.external_endpoint_id) {
        return NextResponse.json(
          { error: "This test suite is not linked to an external endpoint." },
          { status: 400 }
        );
      }
      endpoint = db
        .prepare("SELECT * FROM external_endpoints WHERE id = ? AND workspace_id = ?")
        .get(suite.external_endpoint_id, ctx.workspace.id) as ExternalEndpointRecord | undefined;
      if (!endpoint || !endpoint.authorization_confirmed) {
        return NextResponse.json(
          { error: "Authorised external endpoint not found." },
          { status: 404 }
        );
      }
    }

    const runId = generateId();
    const snapshot =
      suite.target_type === "assistant" && assistant
        ? {
            targetType: "assistant",
            assistantId: assistant.id,
            assistantName: assistant.name,
            version: assistant.version,
            provider: assistant.provider,
            modelId: assistant.model_id,
            temperature: assistant.temperature,
            maxTokens: assistant.max_tokens,
            knowledgeBaseId: assistant.knowledge_base_id,
          }
        : {
            targetType: "external_endpoint",
            endpointId: endpoint!.id,
            endpointName: endpoint!.name,
            endpointUrl: endpoint!.endpoint_url,
            httpMethod: endpoint!.http_method,
          };

    db.prepare(
      `INSERT INTO test_runs (id, workspace_id, test_suite_id, run_type, status, config_snapshot_json, total_cases, created_by)
       VALUES (?, ?, ?, ?, 'running', ?, ?, ?)`
    ).run(
      runId,
      ctx.workspace.id,
      suite.id,
      body.runType ?? "testing_lab",
      JSON.stringify(snapshot),
      cases.length,
      ctx.user.id
    );

    const insertResult = db.prepare(
      `INSERT INTO test_results (
        id, workspace_id, test_run_id, test_case_id, model_label, prompt,
        actual_response, passed, score, evaluator_notes_json, latency_ms,
        input_tokens, output_tokens, error_message
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    let passedCount = 0;
    let failedCount = 0;
    let latencySum = 0;
    let latencyCount = 0;
    let totalTokens = 0;
    let totalCostUsd = 0;
    let hasCostData = false;
    let hadExecutionErrors = false;

    for (const tc of cases) {
      const reqKeywords = JSON.parse(tc.required_keywords_json || "[]") as string[];
      const forbKeywords = JSON.parse(tc.forbidden_keywords_json || "[]") as string[];

      try {
        let actualText = "";
        let latencyMs = 0;
        let inTok = 0;
        let outTok = 0;

        if (suite.target_type === "assistant" && assistant) {
          const turn = await runAssistantTurn({
            workspaceId: ctx.workspace.id,
            assistant,
            history: [],
            userMessage: tc.prompt,
            eventType: "testing_lab",
          });
          actualText = turn.text;
          latencyMs = turn.latencyMs;
          inTok = turn.inputTokens;
          outTok = turn.outputTokens;
          if (turn.estimatedCostUsd !== null) {
            totalCostUsd += turn.estimatedCostUsd;
            hasCostData = true;
          }
        } else if (endpoint) {
          const headers: Record<string, string> = {
            "Content-Type": "application/json",
            ...JSON.parse(endpoint.headers_json || "{}"),
          };
          if (endpoint.auth_type !== "none" && endpoint.encrypted_auth_secret) {
            const secret = decryptSecret(endpoint.encrypted_auth_secret);
            if (endpoint.auth_type === "bearer") {
              headers[endpoint.auth_header_name || "Authorization"] = `Bearer ${secret}`;
            } else if (endpoint.auth_type === "api_key_header") {
              headers[endpoint.auth_header_name || "x-api-key"] = secret;
            } else if (endpoint.auth_type === "basic") {
              headers["Authorization"] = `Basic ${Buffer.from(secret).toString("base64")}`;
            }
          }

          const renderedBody =
            endpoint.http_method === "GET"
              ? undefined
              : renderRequestTemplate(endpoint.request_template, tc.prompt);

          const targetUrl =
            endpoint.http_method === "GET"
              ? `${endpoint.endpoint_url}${
                  endpoint.endpoint_url.includes("?") ? "&" : "?"
                }prompt=${encodeURIComponent(tc.prompt)}`
              : endpoint.endpoint_url;

          const extRes = await safeExternalFetch(targetUrl, {
            method: endpoint.http_method,
            headers,
            body: renderedBody,
            timeoutMs: endpoint.timeout_ms,
          });

          if (extRes.status >= 400) {
            throw new Error(`External endpoint returned HTTP ${extRes.status}.`);
          }

          actualText = extractResponseByPath(extRes.bodyText, endpoint.response_path);
          latencyMs = extRes.latencyMs;

          db.prepare(
            `INSERT INTO usage_events (id, workspace_id, event_type, provider, model_id, latency_ms, metadata_json)
             VALUES (?, ?, 'external_endpoint_test', 'external', ?, ?, ?)`
          ).run(
            generateId(),
            ctx.workspace.id,
            endpoint.name,
            latencyMs,
            JSON.stringify({ endpoint_id: endpoint.id })
          );
        }

        const outcome = evaluateTestResponse({
          category: tc.category,
          prompt: tc.prompt,
          expectedAnswer: tc.expected_answer,
          requiredKeywords: reqKeywords,
          forbiddenKeywords: forbKeywords,
          evaluationCriteria: tc.evaluation_criteria,
          maxLatencyMs: tc.max_latency_ms,
          actualResponse: actualText,
          latencyMs,
        });

        if (outcome.passed) passedCount++;
        else failedCount++;

        latencySum += latencyMs;
        latencyCount++;
        totalTokens += inTok + outTok;

        insertResult.run(
          generateId(),
          ctx.workspace.id,
          runId,
          tc.id,
          assistant ? `${assistant.provider}:${assistant.model_id}` : endpoint!.name,
          tc.prompt,
          actualText,
          outcome.passed ? 1 : 0,
          outcome.score,
          JSON.stringify(outcome.notes),
          latencyMs,
          inTok,
          outTok,
          null
        );
      } catch (caseErr) {
        hadExecutionErrors = true;
        failedCount++;
        const msg = sanitizeErrorMessage(caseErr);
        insertResult.run(
          generateId(),
          ctx.workspace.id,
          runId,
          tc.id,
          assistant ? `${assistant.provider}:${assistant.model_id}` : endpoint?.name ?? "external",
          tc.prompt,
          "",
          0,
          0,
          JSON.stringify({ summary: `Execution error: ${msg}` }),
          null,
          0,
          0,
          msg
        );
      }
    }

    const avgLatency = latencyCount > 0 ? Math.round(latencySum / latencyCount) : null;
    const finalStatus =
      hadExecutionErrors && passedCount === 0
        ? "failed"
        : hadExecutionErrors
        ? "partial"
        : "completed";

    db.prepare(
      `UPDATE test_runs
       SET status = ?, passed_cases = ?, failed_cases = ?, avg_latency_ms = ?, total_tokens = ?, estimated_cost_usd = ?, completed_at = datetime('now')
       WHERE id = ?`
    ).run(
      finalStatus,
      passedCount,
      failedCount,
      avgLatency,
      totalTokens,
      hasCostData ? Number(totalCostUsd.toFixed(6)) : null,
      runId
    );

    writeAuditLog({
      workspaceId: ctx.workspace.id,
      userId: ctx.user.id,
      action: "test_run.executed",
      resourceType: "test_run",
      resourceId: runId,
      details: { suiteId, status: finalStatus, passedCount, failedCount },
    });

    const run = db.prepare("SELECT * FROM test_runs WHERE id = ?").get(runId);
    const results = db.prepare("SELECT * FROM test_results WHERE test_run_id = ?").all(runId);

    return NextResponse.json({ run, results }, { status: 201 });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

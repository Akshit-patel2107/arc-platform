import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb, writeAuditLog } from "@/lib/db/sqlite";
import type {
  AssistantRecord,
  TestResultRecord,
  TestRunRecord,
  TestSuiteRecord,
} from "@/lib/db/types";
import { generateId } from "@/lib/security/crypto";
import { sanitizeErrorMessage } from "@/lib/security/validation";
import { analyzeFailuresAndPropose } from "@/lib/eval/improver";

export async function POST(req: Request) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer", "member"]);
    const body = (await req.json()) as {
      action: "analyze" | "apply";
      testRunId?: string;
      assistantId?: string;
      approvedInstructions?: string;
      approvedTemperature?: number;
      approvedMaxTokens?: number;
      versionNotes?: string;
      addSuggestedCases?: Array<{
        category: string;
        prompt: string;
        expectedAnswer: string;
        requiredKeywords: string[];
      }>;
    };

    const db = getDb();

    if (body.action === "analyze") {
      const runId = (body.testRunId ?? "").trim();
      if (!runId) {
        return NextResponse.json({ error: "Select a test run to analyze." }, { status: 400 });
      }

      const run = db
        .prepare("SELECT * FROM test_runs WHERE id = ? AND workspace_id = ?")
        .get(runId, ctx.workspace.id) as TestRunRecord | undefined;

      if (!run) {
        return NextResponse.json({ error: "Test run not found." }, { status: 404 });
      }

      const suite = db
        .prepare("SELECT * FROM test_suites WHERE id = ?")
        .get(run.test_suite_id) as TestSuiteRecord | undefined;

      const assistant = suite?.assistant_id
        ? (db
            .prepare("SELECT * FROM assistants WHERE id = ? AND workspace_id = ?")
            .get(suite.assistant_id, ctx.workspace.id) as AssistantRecord | undefined)
        : undefined;

      const allResults = db
        .prepare("SELECT * FROM test_results WHERE test_run_id = ? AND workspace_id = ?")
        .all(runId, ctx.workspace.id) as unknown as TestResultRecord[];

      const failedResults = allResults.filter((r) => r.passed === 0);

      const proposal = analyzeFailuresAndPropose({
        assistant: assistant ?? null,
        failedResults,
        allResultsCount: allResults.length,
      });

      return NextResponse.json({
        run,
        suite,
        assistant: assistant ?? null,
        failedCount: failedResults.length,
        totalCount: allResults.length,
        proposal,
      });
    }

    if (body.action === "apply") {
      if (!body.assistantId || !body.approvedInstructions?.trim()) {
        return NextResponse.json(
          { error: "Assistant ID and approved instructions are required to create a new version." },
          { status: 400 }
        );
      }

      const existing = db
        .prepare("SELECT * FROM assistants WHERE id = ? AND workspace_id = ?")
        .get(body.assistantId, ctx.workspace.id) as AssistantRecord | undefined;

      if (!existing) {
        return NextResponse.json({ error: "Target assistant not found." }, { status: 404 });
      }

      const newVersionId = generateId();
      const nextVersion = existing.version + 1;

      db.prepare(
        `INSERT INTO assistants (
          id, workspace_id, project_id, name, description, system_instructions,
          provider_connection_id, provider, model_id, temperature, max_tokens, top_p,
          knowledge_base_id, enabled_tools_json, version, version_notes, parent_assistant_id, status, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)`
      ).run(
        newVersionId,
        ctx.workspace.id,
        existing.project_id,
        existing.name,
        existing.description,
        body.approvedInstructions.trim(),
        existing.provider_connection_id,
        existing.provider,
        existing.model_id,
        body.approvedTemperature ?? existing.temperature,
        body.approvedMaxTokens ?? existing.max_tokens,
        existing.top_p,
        existing.knowledge_base_id,
        existing.enabled_tools_json,
        nextVersion,
        body.versionNotes?.trim() || `Improved from v${existing.version} (pending re-evaluation)`,
        existing.id,
        ctx.user.id
      );

      // Link any test suite pointing to old assistant to optionally test the new version, or let user switch
      if (body.testRunId && Array.isArray(body.addSuggestedCases) && body.addSuggestedCases.length > 0) {
        const run = db
          .prepare("SELECT test_suite_id FROM test_runs WHERE id = ? AND workspace_id = ?")
          .get(body.testRunId, ctx.workspace.id) as { test_suite_id: string } | undefined;

        if (run) {
          const insertCase = db.prepare(
            `INSERT INTO test_cases (
              id, workspace_id, test_suite_id, category, prompt, expected_answer,
              required_keywords_json, forbidden_keywords_json, evaluation_criteria, max_latency_ms
            ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', 'Regression test from Improvement Engine', 10000)`
          );
          for (const c of body.addSuggestedCases.slice(0, 5)) {
            insertCase.run(
              generateId(),
              ctx.workspace.id,
              run.test_suite_id,
              c.category || "regression",
              c.prompt,
              c.expectedAnswer || "",
              JSON.stringify(c.requiredKeywords ?? [])
            );
          }
          // Point suite to new assistant version so verification tests the new version
          db.prepare("UPDATE test_suites SET assistant_id = ?, updated_at = datetime('now') WHERE id = ?").run(
            newVersionId,
            run.test_suite_id
          );
        }
      }

      writeAuditLog({
        workspaceId: ctx.workspace.id,
        userId: ctx.user.id,
        action: "improvement.applied_new_version",
        resourceType: "assistant",
        resourceId: newVersionId,
        details: { previousAssistantId: existing.id, version: nextVersion },
      });

      const created = db.prepare("SELECT * FROM assistants WHERE id = ?").get(newVersionId);
      return NextResponse.json({
        assistant: created,
        notice:
          "New assistant version created. Run a verification test campaign in Testing Lab to confirm improvements.",
      }, { status: 201 });
    }

    return NextResponse.json({ error: "Unsupported improvement action." }, { status: 400 });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

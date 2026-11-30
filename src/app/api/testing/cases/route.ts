import { NextResponse } from "next/server";
import { AuthError, requireAuthContext } from "@/lib/auth/session";
import { getDb } from "@/lib/db/sqlite";
import type { AssistantRecord, ProviderConnectionRecord, ProviderType, TestSuiteRecord } from "@/lib/db/types";
import { decryptSecret, generateId } from "@/lib/security/crypto";
import { sanitizeErrorMessage } from "@/lib/security/validation";
import { invokeProviderCompletion } from "@/lib/ai/providers";

export async function POST(req: Request) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer", "member"]);
    const body = (await req.json()) as {
      action?: "create" | "bulk_import" | "ai_suggest";
      testSuiteId?: string;
      category?: string;
      prompt?: string;
      expectedAnswer?: string;
      requiredKeywords?: string[];
      forbiddenKeywords?: string[];
      evaluationCriteria?: string;
      maxLatencyMs?: number;
      cases?: Array<{
        category?: string;
        prompt: string;
        expectedAnswer?: string;
        requiredKeywords?: string[];
        forbiddenKeywords?: string[];
      }>;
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

    const insertCase = db.prepare(
      `INSERT INTO test_cases (
        id, workspace_id, test_suite_id, category, prompt, expected_answer,
        required_keywords_json, forbidden_keywords_json, evaluation_criteria, max_latency_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    if (body.action === "bulk_import" && Array.isArray(body.cases)) {
      let inserted = 0;
      for (const c of body.cases.slice(0, 50)) {
        if (!c.prompt?.trim()) continue;
        insertCase.run(
          generateId(),
          ctx.workspace.id,
          suiteId,
          c.category || "accuracy",
          c.prompt.trim(),
          (c.expectedAnswer ?? "").trim(),
          JSON.stringify(c.requiredKeywords ?? []),
          JSON.stringify(c.forbiddenKeywords ?? []),
          "Imported test case",
          10000
        );
        inserted++;
      }
      return NextResponse.json({ inserted }, { status: 201 });
    }

    if (body.action === "ai_suggest") {
      // Uses workspace connected model if available to suggest realistic test cases
      const conn = db
        .prepare(
          `SELECT * FROM provider_connections
           WHERE workspace_id = ? AND status = 'connected'
           ORDER BY updated_at DESC LIMIT 1`
        )
        .get(ctx.workspace.id) as ProviderConnectionRecord | undefined;

      if (!conn) {
        return NextResponse.json(
          { error: "Connect a provider API key in Integration Hub to generate AI-suggested test cases." },
          { status: 400 }
        );
      }

      const assistant = suite.assistant_id
        ? (db.prepare("SELECT * FROM assistants WHERE id = ?").get(suite.assistant_id) as
            | AssistantRecord
            | undefined)
        : undefined;

      const modelId =
        conn.provider === "gemini"
          ? "gemini-2.5-flash"
          : conn.provider === "openai"
          ? "gpt-4o-mini"
          : conn.provider === "anthropic"
          ? "claude-3-5-haiku-latest"
          : "llama-3.3-70b-versatile";

      const result = await invokeProviderCompletion({
        provider: conn.provider as ProviderType,
        apiKey: decryptSecret(conn.encrypted_api_key),
        baseUrl: conn.base_url,
        modelId,
        systemInstructions:
          "You are an AI QA engineer. Return ONLY valid JSON array of 3 test case objects with keys: category, prompt, expectedAnswer, requiredKeywords (array of strings), forbiddenKeywords (array of strings).",
        messages: [
          {
            role: "user",
            content: `Generate 3 realistic evaluation test cases for test suite "${suite.name}". ${
              assistant ? `Assistant instructions: ${assistant.system_instructions.slice(0, 500)}` : ""
            }`,
          },
        ],
        temperature: 0.3,
        maxTokens: 900,
      });

      const match = result.text.match(/\[[\s\S]*\]/);
      if (!match) {
        return NextResponse.json(
          { error: "AI suggestion did not return valid JSON test cases. Try adding manually." },
          { status: 422 }
        );
      }

      const suggested = JSON.parse(match[0]) as Array<{
        category?: string;
        prompt?: string;
        expectedAnswer?: string;
        requiredKeywords?: string[];
        forbiddenKeywords?: string[];
      }>;

      let inserted = 0;
      for (const s of suggested.slice(0, 5)) {
        if (!s.prompt) continue;
        insertCase.run(
          generateId(),
          ctx.workspace.id,
          suiteId,
          s.category || "accuracy",
          s.prompt,
          s.expectedAnswer || "",
          JSON.stringify(s.requiredKeywords ?? []),
          JSON.stringify(s.forbiddenKeywords ?? []),
          "AI-generated test case",
          10000
        );
        inserted++;
      }
      return NextResponse.json({ inserted }, { status: 201 });
    }

    const prompt = (body.prompt ?? "").trim();
    if (!prompt) {
      return NextResponse.json({ error: "Test prompt is required." }, { status: 400 });
    }

    const id = generateId();
    insertCase.run(
      id,
      ctx.workspace.id,
      suiteId,
      body.category || "accuracy",
      prompt,
      (body.expectedAnswer ?? "").trim(),
      JSON.stringify(body.requiredKeywords ?? []),
      JSON.stringify(body.forbiddenKeywords ?? []),
      (body.evaluationCriteria ?? "").trim(),
      Math.min(Math.max(body.maxLatencyMs ?? 10000, 1000), 30000)
    );

    const created = db.prepare("SELECT * FROM test_cases WHERE id = ?").get(id);
    return NextResponse.json({ testCase: created }, { status: 201 });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

export async function DELETE(req: Request) {
  try {
    const ctx = await requireAuthContext(["owner", "admin", "developer", "member"]);
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Test case ID required." }, { status: 400 });

    const db = getDb();
    db.prepare("DELETE FROM test_cases WHERE id = ? AND workspace_id = ?").run(
      id,
      ctx.workspace.id
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ error: sanitizeErrorMessage(err) }, { status });
  }
}

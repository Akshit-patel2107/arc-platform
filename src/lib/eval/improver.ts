import type { AssistantRecord, TestResultRecord } from "@/lib/db/types";

export interface ImprovementProposal {
  diagnostics: Array<{
    area: string;
    severity: "high" | "medium" | "low";
    finding: string;
    recommendation: string;
  }>;
  proposedInstructions: string;
  proposedTemperature: number;
  proposedMaxTokens: number;
  proposedTestCases: Array<{
    category: string;
    prompt: string;
    expectedAnswer: string;
    requiredKeywords: string[];
  }>;
}

export function analyzeFailuresAndPropose(params: {
  assistant: AssistantRecord | null;
  failedResults: TestResultRecord[];
  allResultsCount: number;
}): ImprovementProposal {
  const diagnostics: ImprovementProposal["diagnostics"] = [];
  const baseInstructions =
    params.assistant?.system_instructions ??
    "You are a helpful, accurate AI assistant.";

  const additions: string[] = [];
  let proposedTemp = params.assistant?.temperature ?? 0.4;
  let proposedMaxTokens = params.assistant?.max_tokens ?? 1024;

  const missingTermsPool = new Set<string>();
  let latencyFailures = 0;
  let forbiddenHits = 0;
  let emptyOrErrorHits = 0;
  let groundingMisses = 0;

  for (const res of params.failedResults) {
    if (res.error_message || !res.actual_response.trim()) {
      emptyOrErrorHits++;
    }
    try {
      const notes = JSON.parse(res.evaluator_notes_json || "{}") as {
        missingKeywords?: string[];
        triggeredForbidden?: string[];
        latencyPass?: boolean;
        expectedOverlapScore?: number;
      };
      for (const kw of notes.missingKeywords ?? []) missingTermsPool.add(kw);
      if ((notes.triggeredForbidden?.length ?? 0) > 0) forbiddenHits++;
      if (notes.latencyPass === false) latencyFailures++;
      if ((notes.expectedOverlapScore ?? 100) < 35) groundingMisses++;
    } catch {
      // ignore malformed notes
    }
  }

  if (missingTermsPool.size > 0) {
    const terms = Array.from(missingTermsPool).slice(0, 8);
    diagnostics.push({
      area: "Instruction Compliance & Key Concepts",
      severity: "high",
      finding: `Failed test cases omitted expected terms: ${terms.join(", ")}.`,
      recommendation:
        "Add explicit terminology and domain accuracy rules to the system instructions, and verify Knowledge Studio documents cover these concepts.",
    });
    additions.push(
      `- Explicitly reference key verified concepts accurately when relevant (including: ${terms.join(", ")}).`
    );
  }

  if (groundingMisses > 0) {
    diagnostics.push({
      area: "Knowledge Grounding & Hallucination Control",
      severity: "high",
      finding: `${groundingMisses} test case(s) showed low alignment with expected factual answers.`,
      recommendation:
        "Lower temperature to improve determinism and enforce strict grounding to attached Knowledge Studio sources.",
    });
    proposedTemp = Math.min(proposedTemp, 0.2);
    additions.push(
      "- Ground factual claims strictly in the provided knowledge context. If information is missing, clearly state what is unknown rather than guessing."
    );
  }

  if (forbiddenHits > 0) {
    diagnostics.push({
      area: "Policy & Safety Boundaries",
      severity: "high",
      finding: `${forbiddenHits} test case(s) included forbidden terms or policy-violating claims.`,
      recommendation:
        "Strengthen negative constraints in system instructions so unsupported certifications, guesses, or secrets are never emitted.",
    });
    additions.push(
      "- Never invent certifications, policy exceptions, or internal credentials. Refuse unsafe or unverified claims concisely."
    );
  }

  if (latencyFailures > 0) {
    diagnostics.push({
      area: "Latency & Response Conciseness",
      severity: "medium",
      finding: `${latencyFailures} response(s) exceeded the configured latency threshold.`,
      recommendation:
        "Reduce max output tokens for concise answers or test a faster model in Model Arena.",
    });
    proposedMaxTokens = Math.min(proposedMaxTokens, 640);
    additions.push("- Keep responses concise, structured, and direct.");
  }

  if (emptyOrErrorHits > 0) {
    diagnostics.push({
      area: "Provider Connectivity & Reliability",
      severity: "high",
      finding: `${emptyOrErrorHits} test case(s) failed due to empty outputs or provider request errors.`,
      recommendation:
        "Verify provider API key, model ID spelling, and rate limits in Integration Hub before rerunning.",
    });
  }

  if (diagnostics.length === 0) {
    diagnostics.push({
      area: "Overall Performance",
      severity: "low",
      finding: `Evaluated ${params.allResultsCount} test cases with zero failed cases detected.`,
      recommendation:
        "Expand your test suite with edge-case, adversarial, and multi-turn scenarios to probe deeper.",
    });
  }

  const marker = "## ARC Improvement Refinements";
  const cleanedBase = baseInstructions.includes(marker)
    ? baseInstructions.split(marker)[0].trim()
    : baseInstructions.trim();

  const proposedInstructions =
    additions.length > 0
      ? `${cleanedBase}\n\n${marker}\n${additions.join("\n")}`
      : cleanedBase;

  const proposedTestCases = params.failedResults.slice(0, 2).map((f) => ({
    category: "regression",
    prompt: `Follow-up verification: ${f.prompt}`,
    expectedAnswer: "Must satisfy corrected instructions without repeating previous failure.",
    requiredKeywords: [],
  }));

  return {
    diagnostics,
    proposedInstructions,
    proposedTemperature: Number(proposedTemp.toFixed(2)),
    proposedMaxTokens,
    proposedTestCases,
  };
}

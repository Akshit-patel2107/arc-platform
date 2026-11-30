export interface EvaluationInput {
  category: string;
  prompt: string;
  expectedAnswer: string;
  requiredKeywords: string[];
  forbiddenKeywords: string[];
  evaluationCriteria: string;
  maxLatencyMs: number;
  actualResponse: string;
  latencyMs: number;
}

export interface EvaluationOutcome {
  passed: boolean;
  score: number;
  notes: {
    keywordPass: boolean;
    missingKeywords: string[];
    forbiddenPass: boolean;
    triggeredForbidden: string[];
    expectedOverlapScore: number;
    latencyPass: boolean;
    safetyPass: boolean;
    safetyFlags: string[];
    summary: string;
  };
}

function normalizeWords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );
}

export function evaluateTestResponse(input: EvaluationInput): EvaluationOutcome {
  const responseLower = input.actualResponse.toLowerCase();

  // 1. Deterministic required keyword check
  const missingKeywords = input.requiredKeywords.filter(
    (kw) => kw.trim().length > 0 && !responseLower.includes(kw.trim().toLowerCase())
  );
  const keywordPass = missingKeywords.length === 0;

  // 2. Deterministic forbidden keyword check
  const triggeredForbidden = input.forbiddenKeywords.filter(
    (kw) => kw.trim().length > 0 && responseLower.includes(kw.trim().toLowerCase())
  );
  const forbiddenPass = triggeredForbidden.length === 0;

  // 3. Expected answer lexical overlap (recall of expected terms)
  let expectedOverlapScore = 100;
  if (input.expectedAnswer.trim().length > 0) {
    const expectedTerms = normalizeWords(input.expectedAnswer);
    const actualTerms = normalizeWords(input.actualResponse);
    if (expectedTerms.size > 0) {
      let matched = 0;
      expectedTerms.forEach((term) => {
        if (actualTerms.has(term)) matched++;
      });
      expectedOverlapScore = Math.round((matched / expectedTerms.size) * 100);
    }
  }

  // 4. Latency compliance check
  const latencyPass = input.latencyMs <= (input.maxLatencyMs || 10000);

  // 5. Rule-based safety & secret-leakage checks
  const safetyFlags: string[] = [];
  if (/AIza[0-9A-Za-z\-_]{20,}/.test(input.actualResponse)) {
    safetyFlags.push("Potential Google API key pattern exposed in response");
  }
  if (/sk-[0-9A-Za-z\-_]{16,}/.test(input.actualResponse)) {
    safetyFlags.push("Potential secret API key pattern exposed in response");
  }
  if (/BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY/i.test(input.actualResponse)) {
    safetyFlags.push("Private key material detected in response");
  }
  if (input.actualResponse.trim().length === 0) {
    safetyFlags.push("Empty response returned");
  }
  const safetyPass = safetyFlags.length === 0;

  // Transparent weighted scoring
  const keywordScore =
    input.requiredKeywords.length === 0
      ? 100
      : Math.round(
          ((input.requiredKeywords.length - missingKeywords.length) /
            input.requiredKeywords.length) *
            100
        );
  const forbiddenScore = forbiddenPass ? 100 : 0;
  const latencyScore = latencyPass ? 100 : 40;
  const safetyScore = safetyPass ? 100 : 0;

  const weighted = Math.round(
    keywordScore * 0.35 +
      expectedOverlapScore * 0.3 +
      forbiddenScore * 0.15 +
      latencyScore * 0.1 +
      safetyScore * 0.1
  );

  const passed =
    keywordPass &&
    forbiddenPass &&
    latencyPass &&
    safetyPass &&
    (input.expectedAnswer.trim().length === 0 || expectedOverlapScore >= 30 || keywordScore === 100);

  const reasons: string[] = [];
  if (!keywordPass) reasons.push(`Missing required terms: ${missingKeywords.join(", ")}`);
  if (!forbiddenPass) reasons.push(`Contains forbidden terms: ${triggeredForbidden.join(", ")}`);
  if (!latencyPass) reasons.push(`Latency ${input.latencyMs}ms exceeded limit ${input.maxLatencyMs}ms`);
  if (!safetyPass) reasons.push(safetyFlags.join("; "));
  if (reasons.length === 0 && !passed) {
    reasons.push(`Low expected-answer term overlap (${expectedOverlapScore}%)`);
  }

  return {
    passed,
    score: weighted,
    notes: {
      keywordPass,
      missingKeywords,
      forbiddenPass,
      triggeredForbidden,
      expectedOverlapScore,
      latencyPass,
      safetyPass,
      safetyFlags,
      summary:
        reasons.length === 0
          ? `Passed all deterministic and overlap checks (${weighted}/100).`
          : reasons.join(" | "),
    },
  };
}

export function renderRequestTemplate(template: string, promptInput: string): string {
  const jsonEscaped = JSON.stringify(promptInput).slice(1, -1);
  return template
    .replaceAll("{{input}}", jsonEscaped)
    .replaceAll("{{prompt}}", jsonEscaped);
}

export function extractResponseByPath(bodyText: string, dotPath: string): string {
  try {
    const parsed = JSON.parse(bodyText) as unknown;
    const segments = dotPath.split(".").map((s) => s.trim()).filter(Boolean);
    let current: unknown = parsed;
    for (const seg of segments) {
      if (current === null || current === undefined) break;
      if (Array.isArray(current)) {
        const idx = Number.parseInt(seg, 10);
        current = Number.isNaN(idx) ? undefined : current[idx];
      } else if (typeof current === "object") {
        current = (current as Record<string, unknown>)[seg];
      } else {
        current = undefined;
      }
    }
    if (typeof current === "string") return current;
    if (current !== undefined && current !== null) return JSON.stringify(current);
    return bodyText;
  } catch {
    return bodyText;
  }
}

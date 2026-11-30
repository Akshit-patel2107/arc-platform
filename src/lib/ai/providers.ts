import type { ProviderType } from "@/lib/db/types";
import { validateSafeExternalUrl } from "@/lib/security/ssrf";
import { redactSecrets } from "@/lib/security/validation";

export interface ProviderCapabilitySpec {
  id: ProviderType;
  name: string;
  description: string;
  supportsSystemPrompt: boolean;
  supportsTopP: boolean;
  supportsEmbeddings: boolean;
  defaultModel: string;
  models: Array<{
    id: string;
    label: string;
    inputCostPer1MUsd: number | null;
    outputCostPer1MUsd: number | null;
  }>;
}

export const PROVIDER_SPECS: Record<ProviderType, ProviderCapabilitySpec> = {
  gemini: {
    id: "gemini",
    name: "Google Gemini",
    description: "Fast multimodal & reasoning models with generous free tier via Google AI Studio.",
    supportsSystemPrompt: true,
    supportsTopP: true,
    supportsEmbeddings: true,
    defaultModel: "gemini-2.5-flash",
    models: [
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", inputCostPer1MUsd: 0.15, outputCostPer1MUsd: 0.6 },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", inputCostPer1MUsd: 1.25, outputCostPer1MUsd: 10.0 },
      { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash", inputCostPer1MUsd: 0.1, outputCostPer1MUsd: 0.4 },
    ],
  },
  openai: {
    id: "openai",
    name: "OpenAI",
    description: "GPT-4o and GPT-4.1 model family via api.openai.com.",
    supportsSystemPrompt: true,
    supportsTopP: true,
    supportsEmbeddings: true,
    defaultModel: "gpt-4o-mini",
    models: [
      { id: "gpt-4o-mini", label: "GPT-4o mini", inputCostPer1MUsd: 0.15, outputCostPer1MUsd: 0.6 },
      { id: "gpt-4o", label: "GPT-4o", inputCostPer1MUsd: 2.5, outputCostPer1MUsd: 10.0 },
      { id: "gpt-4.1-mini", label: "GPT-4.1 mini", inputCostPer1MUsd: 0.4, outputCostPer1MUsd: 1.6 },
    ],
  },
  anthropic: {
    id: "anthropic",
    name: "Anthropic Claude",
    description: "Claude 3.5 / 3.7 models via api.anthropic.com.",
    supportsSystemPrompt: true,
    supportsTopP: true,
    supportsEmbeddings: false,
    defaultModel: "claude-3-5-haiku-latest",
    models: [
      { id: "claude-3-5-haiku-latest", label: "Claude 3.5 Haiku", inputCostPer1MUsd: 0.8, outputCostPer1MUsd: 4.0 },
      { id: "claude-3-7-sonnet-latest", label: "Claude 3.7 Sonnet", inputCostPer1MUsd: 3.0, outputCostPer1MUsd: 15.0 },
    ],
  },
  openai_compatible: {
    id: "openai_compatible",
    name: "OpenAI-Compatible Endpoint",
    description: "Groq, Together, OpenRouter, or custom hosted OpenAI-compatible APIs.",
    supportsSystemPrompt: true,
    supportsTopP: true,
    supportsEmbeddings: false,
    defaultModel: "llama-3.3-70b-versatile",
    models: [
      { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B", inputCostPer1MUsd: null, outputCostPer1MUsd: null },
      { id: "deepseek-chat", label: "DeepSeek Chat", inputCostPer1MUsd: null, outputCostPer1MUsd: null },
    ],
  },
};

export function estimateCostUsd(
  provider: ProviderType,
  modelId: string,
  inputTokens: number,
  outputTokens: number
): number | null {
  const spec = PROVIDER_SPECS[provider];
  const model = spec?.models.find((m) => m.id === modelId);
  if (!model || model.inputCostPer1MUsd === null || model.outputCostPer1MUsd === null) {
    return null;
  }
  const cost =
    (inputTokens / 1_000_000) * model.inputCostPer1MUsd +
    (outputTokens / 1_000_000) * model.outputCostPer1MUsd;
  return Number(cost.toFixed(6));
}

export async function validateProviderKey(params: {
  provider: ProviderType;
  apiKey: string;
  baseUrl?: string | null;
}): Promise<{ valid: boolean; message: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    if (params.provider === "gemini") {
      const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(params.apiKey)}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        return {
          valid: false,
          message: redactSecrets(`Gemini rejected credentials (HTTP ${res.status}): ${body.slice(0, 180)}`),
        };
      }
      return { valid: true, message: "Gemini API key verified successfully." };
    }

    if (params.provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${params.apiKey}` },
        signal: controller.signal,
      });
      if (!res.ok) {
        return { valid: false, message: `OpenAI rejected credentials (HTTP ${res.status}).` };
      }
      return { valid: true, message: "OpenAI API key verified successfully." };
    }

    if (params.provider === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/models", {
        headers: {
          "x-api-key": params.apiKey,
          "anthropic-version": "2023-06-01",
        },
        signal: controller.signal,
      });
      if (!res.ok) {
        return { valid: false, message: `Anthropic rejected credentials (HTTP ${res.status}).` };
      }
      return { valid: true, message: "Anthropic API key verified successfully." };
    }

    if (params.provider === "openai_compatible") {
      if (!params.baseUrl) {
        return { valid: false, message: "Base URL is required for OpenAI-compatible providers." };
      }
      const parsed = await validateSafeExternalUrl(params.baseUrl);
      const target = `${parsed.toString().replace(/\/$/, "")}/models`;
      const res = await fetch(target, {
        headers: { Authorization: `Bearer ${params.apiKey}` },
        signal: controller.signal,
      });
      if (!res.ok) {
        return { valid: false, message: `Endpoint rejected credentials (HTTP ${res.status}).` };
      }
      return { valid: true, message: "Custom OpenAI-compatible endpoint verified." };
    }

    return { valid: false, message: "Unsupported provider." };
  } catch (err) {
    return {
      valid: false,
      message: redactSecrets(err instanceof Error ? err.message : "Validation failed."),
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface CompletionResult {
  text: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number | null;
}

export async function invokeProviderCompletion(params: {
  provider: ProviderType;
  apiKey: string;
  baseUrl?: string | null;
  modelId: string;
  systemInstructions: string;
  messages: ChatTurn[];
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  timeoutMs?: number;
}): Promise<CompletionResult> {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 25000);

  try {
    if (params.provider === "gemini") {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        params.modelId
      )}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

      const contents = params.messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: params.systemInstructions }] },
          contents,
          generationConfig: {
            temperature: params.temperature ?? 0.4,
            maxOutputTokens: params.maxTokens ?? 1024,
            topP: params.topP ?? 0.95,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error?.message ?? `Gemini HTTP ${res.status}`;
        throw new Error(redactSecrets(msg));
      }

      const text =
        data?.candidates?.[0]?.content?.parts
          ?.map((p: { text?: string }) => p.text ?? "")
          .join("") ?? "";
      const inputTokens = Number(data?.usageMetadata?.promptTokenCount ?? 0);
      const outputTokens = Number(data?.usageMetadata?.candidatesTokenCount ?? 0);

      return {
        text,
        latencyMs: Date.now() - start,
        inputTokens,
        outputTokens,
        estimatedCostUsd: estimateCostUsd("gemini", params.modelId, inputTokens, outputTokens),
      };
    }

    if (params.provider === "openai" || params.provider === "openai_compatible") {
      let base = "https://api.openai.com/v1";
      if (params.provider === "openai_compatible") {
        if (!params.baseUrl) throw new Error("Base URL is missing for custom provider.");
        const safe = await validateSafeExternalUrl(params.baseUrl);
        base = safe.toString().replace(/\/$/, "");
      }

      const res = await fetch(`${base}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${params.apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: params.modelId,
          temperature: params.temperature ?? 0.4,
          max_tokens: params.maxTokens ?? 1024,
          top_p: params.topP ?? 0.95,
          messages: [
            { role: "system", content: params.systemInstructions },
            ...params.messages,
          ],
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error?.message ?? `Provider HTTP ${res.status}`;
        throw new Error(redactSecrets(msg));
      }

      const text = data?.choices?.[0]?.message?.content ?? "";
      const inputTokens = Number(data?.usage?.prompt_tokens ?? 0);
      const outputTokens = Number(data?.usage?.completion_tokens ?? 0);

      return {
        text,
        latencyMs: Date.now() - start,
        inputTokens,
        outputTokens,
        estimatedCostUsd: estimateCostUsd(params.provider, params.modelId, inputTokens, outputTokens),
      };
    }

    if (params.provider === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": params.apiKey,
          "anthropic-version": "2023-06-01",
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: params.modelId,
          system: params.systemInstructions,
          max_tokens: params.maxTokens ?? 1024,
          temperature: params.temperature ?? 0.4,
          top_p: params.topP ?? 0.95,
          messages: params.messages,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error?.message ?? `Anthropic HTTP ${res.status}`;
        throw new Error(redactSecrets(msg));
      }

      const text =
        data?.content
          ?.map((block: { text?: string }) => block.text ?? "")
          .join("") ?? "";
      const inputTokens = Number(data?.usage?.input_tokens ?? 0);
      const outputTokens = Number(data?.usage?.output_tokens ?? 0);

      return {
        text,
        latencyMs: Date.now() - start,
        inputTokens,
        outputTokens,
        estimatedCostUsd: estimateCostUsd("anthropic", params.modelId, inputTokens, outputTokens),
      };
    }

    throw new Error(`Unsupported provider '${params.provider}'.`);
  } finally {
    clearTimeout(timer);
  }
}

export async function generateProviderEmbedding(params: {
  provider: ProviderType;
  apiKey: string;
  text: string;
}): Promise<{ embedding: number[]; model: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    if (params.provider === "gemini") {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${encodeURIComponent(
        params.apiKey
      )}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          model: "models/text-embedding-004",
          content: { parts: [{ text: params.text.slice(0, 8000) }] },
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const values = data?.embedding?.values;
      if (Array.isArray(values) && values.length > 0) {
        return { embedding: values, model: "text-embedding-004" };
      }
      return null;
    }

    if (params.provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${params.apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: "text-embedding-3-small",
          input: params.text.slice(0, 8000),
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const values = data?.data?.[0]?.embedding;
      if (Array.isArray(values) && values.length > 0) {
        return { embedding: values, model: "text-embedding-3-small" };
      }
      return null;
    }

    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

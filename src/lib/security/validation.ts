import { z } from "zod";

export const RegisterSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters long.")
    .max(128, "Password is too long."),
  fullName: z.string().trim().min(2, "Please enter your name.").max(80),
  workspaceName: z.string().trim().min(2).max(60).optional(),
});

export const LoginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export const ProviderConnectionSchema = z.object({
  provider: z.enum(["gemini", "openai", "anthropic", "openai_compatible"]),
  displayName: z.string().trim().min(2).max(60),
  apiKey: z.string().trim().min(8, "API key looks too short.").max(512),
  baseUrl: z.string().trim().url().optional().or(z.literal("")),
});

export const AssistantCreateSchema = z.object({
  name: z.string().trim().min(2, "Assistant name is required.").max(80),
  description: z.string().trim().max(500).default(""),
  systemInstructions: z.string().trim().min(10, "Provide clear system instructions (at least 10 characters).").max(16000),
  projectId: z.string().trim().optional().nullable(),
  providerConnectionId: z.string().trim().optional().nullable(),
  provider: z.string().trim().min(1),
  modelId: z.string().trim().min(1),
  temperature: z.number().min(0).max(2).default(0.4),
  maxTokens: z.number().int().min(64).max(8192).default(1024),
  topP: z.number().min(0).max(1).default(0.95),
  knowledgeBaseId: z.string().trim().optional().nullable(),
  enabledTools: z.array(z.string()).default([]),
  versionNotes: z.string().trim().max(240).default("Initial version"),
});

export const ExternalEndpointSchema = z.object({
  name: z.string().trim().min(2).max(80),
  endpointUrl: z.string().trim().url("Enter a valid HTTP/HTTPS endpoint URL."),
  httpMethod: z.enum(["POST", "GET", "PUT"]).default("POST"),
  authType: z.enum(["none", "bearer", "api_key_header", "basic"]).default("none"),
  authSecret: z.string().max(1024).optional(),
  authHeaderName: z.string().trim().max(64).default("Authorization"),
  headersJson: z.record(z.string()).default({}),
  requestTemplate: z.string().min(2).max(8000).default('{"prompt": "{{input}}"}'),
  responsePath: z.string().trim().min(1).max(200).default("response"),
  timeoutMs: z.number().int().min(1000).max(30000).default(15000),
  authorizationConfirmed: z.literal(true, {
    errorMap: () => ({ message: "You must confirm that you own or are authorised to test this endpoint." }),
  }),
});

export function redactSecrets(input: string): string {
  return input
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, "[REDACTED_GEMINI_KEY]")
    .replace(/sk-[0-9A-Za-z\-_]{16,}/g, "[REDACTED_API_KEY]")
    .replace(/Bearer\s+[0-9A-Za-z\-_.=]{12,}/gi, "Bearer [REDACTED_TOKEN]");
}

export function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : "An unexpected error occurred.";
  return redactSecrets(raw).slice(0, 400);
}

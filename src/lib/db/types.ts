export type WorkspaceRole = "owner" | "admin" | "developer" | "member" | "viewer";
export type PlanTier = "free" | "pro" | "team" | "enterprise";
export type ProviderType = "gemini" | "openai" | "anthropic" | "openai_compatible";

export interface UserRecord {
  id: string;
  email: string;
  full_name: string;
  password_hash: string;
  role_title: string;
  onboarding_completed: number;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceRecord {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
  plan: PlanTier;
  monthly_request_limit: number;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceMemberRecord {
  id: string;
  workspace_id: string;
  user_id: string;
  role: WorkspaceRole;
  created_at: string;
}

export interface ProjectRecord {
  id: string;
  workspace_id: string;
  name: string;
  description: string;
  project_type: "assistant" | "evaluation" | "hybrid";
  status: "active" | "archived";
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProviderConnectionRecord {
  id: string;
  workspace_id: string;
  provider: ProviderType;
  display_name: string;
  base_url: string | null;
  encrypted_api_key: string;
  key_hint: string;
  status: "connected" | "error" | "pending" | "revoked";
  last_validated_at: string | null;
  last_error: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssistantRecord {
  id: string;
  workspace_id: string;
  project_id: string | null;
  name: string;
  description: string;
  system_instructions: string;
  provider_connection_id: string | null;
  provider: string;
  model_id: string;
  temperature: number;
  max_tokens: number;
  top_p: number;
  knowledge_base_id: string | null;
  enabled_tools_json: string;
  version: number;
  version_notes: string;
  parent_assistant_id: string | null;
  status: "draft" | "published" | "archived";
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeBaseRecord {
  id: string;
  workspace_id: string;
  project_id: string | null;
  name: string;
  description: string;
  embedding_provider: string;
  embedding_model: string;
  chunk_size: number;
  chunk_overlap: number;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeFileRecord {
  id: string;
  workspace_id: string;
  knowledge_base_id: string;
  file_name: string;
  file_type: "pdf" | "txt" | "docx" | "csv";
  file_size_bytes: number;
  storage_path: string;
  status: "queued" | "processing" | "ready" | "error";
  chunk_count: number;
  char_count: number;
  error_message: string | null;
  metadata_json: string;
  created_at: string;
  updated_at: string;
}

export interface DocumentChunkRecord {
  id: string;
  workspace_id: string;
  knowledge_base_id: string;
  knowledge_file_id: string;
  chunk_index: number;
  content: string;
  token_estimate: number;
  embedding_json: string | null;
  metadata_json: string;
  created_at: string;
}

export interface ExternalEndpointRecord {
  id: string;
  workspace_id: string;
  name: string;
  endpoint_url: string;
  http_method: "POST" | "GET" | "PUT";
  auth_type: "none" | "bearer" | "api_key_header" | "basic";
  encrypted_auth_secret: string | null;
  auth_header_name: string;
  headers_json: string;
  request_template: string;
  response_path: string;
  timeout_ms: number;
  authorization_confirmed: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface TestSuiteRecord {
  id: string;
  workspace_id: string;
  project_id: string | null;
  name: string;
  description: string;
  target_type: "assistant" | "external_endpoint";
  assistant_id: string | null;
  external_endpoint_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface TestCaseRecord {
  id: string;
  workspace_id: string;
  test_suite_id: string;
  category: string;
  prompt: string;
  expected_answer: string;
  required_keywords_json: string;
  forbidden_keywords_json: string;
  evaluation_criteria: string;
  max_latency_ms: number;
  created_at: string;
}

export interface TestRunRecord {
  id: string;
  workspace_id: string;
  test_suite_id: string;
  run_type: "testing_lab" | "model_arena" | "verification";
  status: "queued" | "running" | "completed" | "failed" | "partial";
  config_snapshot_json: string;
  total_cases: number;
  passed_cases: number;
  failed_cases: number;
  avg_latency_ms: number | null;
  total_tokens: number;
  estimated_cost_usd: number | null;
  started_at: string;
  completed_at: string | null;
  created_by: string | null;
}

export interface TestResultRecord {
  id: string;
  workspace_id: string;
  test_run_id: string;
  test_case_id: string | null;
  model_label: string;
  prompt: string;
  actual_response: string;
  passed: number;
  score: number;
  evaluator_notes_json: string;
  latency_ms: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  error_message: string | null;
  created_at: string;
}

export interface QualityPassportRecord {
  id: string;
  workspace_id: string;
  test_run_id: string;
  version: number;
  title: string;
  methodology_label: string;
  summary_metrics_json: string;
  security_checks_json: string;
  is_public: number;
  share_token: string | null;
  created_by: string | null;
  created_at: string;
}

export interface DeploymentRecord {
  id: string;
  workspace_id: string;
  assistant_id: string;
  public_slug: string;
  status: "active" | "paused" | "revoked";
  access_mode: "public" | "private_token";
  encrypted_access_token: string | null;
  allowed_domains_json: string;
  daily_message_limit: number;
  widget_config_json: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface UsageEventRecord {
  id: string;
  workspace_id: string;
  event_type: string;
  provider: string | null;
  model_id: string | null;
  input_tokens: number;
  output_tokens: number;
  latency_ms: number | null;
  estimated_cost_usd: number | null;
  metadata_json: string;
  created_at: string;
}

export interface AuditLogRecord {
  id: string;
  workspace_id: string | null;
  user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  details_json: string;
  ip_address: string | null;
  created_at: string;
}

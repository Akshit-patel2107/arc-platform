import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

let dbInstance: DatabaseSync | null = null;

export function getDbPath(): string {
  const customPath = process.env.ARC_SQLITE_PATH?.trim();
  if (customPath) {
    const dir = path.dirname(customPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return customPath;
  }
  const dataDir = path.join(process.cwd(), ".arc-data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return path.join(dataDir, "arc.db");
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dbPath = getDbPath();
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  initSchema(db);
  dbInstance = db;
  return db;
}

export function resetDbForTesting(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      role_title TEXT NOT NULL DEFAULT 'Builder',
      onboarding_completed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'team', 'enterprise')),
      monthly_request_limit INTEGER NOT NULL DEFAULT 500,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS workspace_members (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'developer', 'member', 'viewer')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (workspace_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      project_type TEXT NOT NULL DEFAULT 'hybrid' CHECK (project_type IN ('assistant', 'evaluation', 'hybrid')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS provider_connections (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      provider TEXT NOT NULL CHECK (provider IN ('gemini', 'openai', 'anthropic', 'openai_compatible')),
      display_name TEXT NOT NULL,
      base_url TEXT,
      encrypted_api_key TEXT NOT NULL,
      key_hint TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('connected', 'error', 'pending', 'revoked')),
      last_validated_at TEXT,
      last_error TEXT,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS knowledge_bases (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      embedding_provider TEXT NOT NULL DEFAULT 'local_bm25',
      embedding_model TEXT NOT NULL DEFAULT 'arc-lexical-v1',
      chunk_size INTEGER NOT NULL DEFAULT 750,
      chunk_overlap INTEGER NOT NULL DEFAULT 120,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS assistants (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      system_instructions TEXT NOT NULL,
      provider_connection_id TEXT REFERENCES provider_connections(id) ON DELETE SET NULL,
      provider TEXT NOT NULL DEFAULT 'gemini',
      model_id TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
      temperature REAL NOT NULL DEFAULT 0.4,
      max_tokens INTEGER NOT NULL DEFAULT 1024,
      top_p REAL NOT NULL DEFAULT 0.95,
      knowledge_base_id TEXT REFERENCES knowledge_bases(id) ON DELETE SET NULL,
      enabled_tools_json TEXT NOT NULL DEFAULT '[]',
      version INTEGER NOT NULL DEFAULT 1,
      version_notes TEXT NOT NULL DEFAULT 'Initial version',
      parent_assistant_id TEXT REFERENCES assistants(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS knowledge_files (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      knowledge_base_id TEXT NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL CHECK (file_type IN ('pdf', 'txt', 'docx', 'csv')),
      file_size_bytes INTEGER NOT NULL,
      storage_path TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'ready', 'error')),
      chunk_count INTEGER NOT NULL DEFAULT 0,
      char_count INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS document_chunks (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      knowledge_base_id TEXT NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
      knowledge_file_id TEXT NOT NULL REFERENCES knowledge_files(id) ON DELETE CASCADE,
      chunk_index INTEGER NOT NULL,
      content TEXT NOT NULL,
      token_estimate INTEGER NOT NULL DEFAULT 0,
      embedding_json TEXT,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      assistant_id TEXT NOT NULL REFERENCES assistants(id) ON DELETE CASCADE,
      deployment_id TEXT,
      title TEXT NOT NULL DEFAULT 'New Conversation',
      source TEXT NOT NULL DEFAULT 'builder_preview' CHECK (source IN ('builder_preview', 'share_link', 'embed_widget', 'api')),
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('system', 'user', 'assistant')),
      content TEXT NOT NULL,
      citations_json TEXT NOT NULL DEFAULT '[]',
      latency_ms INTEGER,
      input_tokens INTEGER,
      output_tokens INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS external_endpoints (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      endpoint_url TEXT NOT NULL,
      http_method TEXT NOT NULL DEFAULT 'POST' CHECK (http_method IN ('POST', 'GET', 'PUT')),
      auth_type TEXT NOT NULL DEFAULT 'none' CHECK (auth_type IN ('none', 'bearer', 'api_key_header', 'basic')),
      encrypted_auth_secret TEXT,
      auth_header_name TEXT NOT NULL DEFAULT 'Authorization',
      headers_json TEXT NOT NULL DEFAULT '{}',
      request_template TEXT NOT NULL DEFAULT '{"prompt": "{{input}}"}',
      response_path TEXT NOT NULL DEFAULT 'response',
      timeout_ms INTEGER NOT NULL DEFAULT 15000,
      authorization_confirmed INTEGER NOT NULL DEFAULT 0,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS test_suites (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      target_type TEXT NOT NULL DEFAULT 'assistant' CHECK (target_type IN ('assistant', 'external_endpoint')),
      assistant_id TEXT REFERENCES assistants(id) ON DELETE SET NULL,
      external_endpoint_id TEXT REFERENCES external_endpoints(id) ON DELETE SET NULL,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS test_cases (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      test_suite_id TEXT NOT NULL REFERENCES test_suites(id) ON DELETE CASCADE,
      category TEXT NOT NULL DEFAULT 'accuracy',
      prompt TEXT NOT NULL,
      expected_answer TEXT NOT NULL DEFAULT '',
      required_keywords_json TEXT NOT NULL DEFAULT '[]',
      forbidden_keywords_json TEXT NOT NULL DEFAULT '[]',
      evaluation_criteria TEXT NOT NULL DEFAULT '',
      max_latency_ms INTEGER NOT NULL DEFAULT 10000,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS test_runs (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      test_suite_id TEXT NOT NULL REFERENCES test_suites(id) ON DELETE CASCADE,
      run_type TEXT NOT NULL DEFAULT 'testing_lab' CHECK (run_type IN ('testing_lab', 'model_arena', 'verification')),
      status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed', 'partial')),
      config_snapshot_json TEXT NOT NULL DEFAULT '{}',
      total_cases INTEGER NOT NULL DEFAULT 0,
      passed_cases INTEGER NOT NULL DEFAULT 0,
      failed_cases INTEGER NOT NULL DEFAULT 0,
      avg_latency_ms INTEGER,
      total_tokens INTEGER NOT NULL DEFAULT 0,
      estimated_cost_usd REAL,
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS test_results (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      test_run_id TEXT NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
      test_case_id TEXT REFERENCES test_cases(id) ON DELETE SET NULL,
      model_label TEXT NOT NULL DEFAULT 'primary',
      prompt TEXT NOT NULL,
      actual_response TEXT NOT NULL DEFAULT '',
      passed INTEGER NOT NULL DEFAULT 0,
      score REAL NOT NULL DEFAULT 0,
      evaluator_notes_json TEXT NOT NULL DEFAULT '{}',
      latency_ms INTEGER,
      input_tokens INTEGER,
      output_tokens INTEGER,
      error_message TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS quality_passports (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      test_run_id TEXT NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
      version INTEGER NOT NULL DEFAULT 1,
      title TEXT NOT NULL,
      methodology_label TEXT NOT NULL DEFAULT 'ARC Quality Evaluation — Based on the configured test suite.',
      summary_metrics_json TEXT NOT NULL DEFAULT '{}',
      security_checks_json TEXT NOT NULL DEFAULT '[]',
      is_public INTEGER NOT NULL DEFAULT 0,
      share_token TEXT UNIQUE,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS deployments (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      assistant_id TEXT NOT NULL REFERENCES assistants(id) ON DELETE CASCADE,
      public_slug TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'revoked')),
      access_mode TEXT NOT NULL DEFAULT 'public' CHECK (access_mode IN ('public', 'private_token')),
      encrypted_access_token TEXT,
      allowed_domains_json TEXT NOT NULL DEFAULT '[]',
      daily_message_limit INTEGER NOT NULL DEFAULT 250,
      widget_config_json TEXT NOT NULL DEFAULT '{"accentColor":"#C9B8A7","title":"ARC Assistant","welcomeMessage":"Hello! How can I help you today?","position":"bottom-right"}',
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS usage_events (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      provider TEXT,
      model_id TEXT,
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      latency_ms INTEGER,
      estimated_cost_usd REAL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      workspace_id TEXT REFERENCES workspaces(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT,
      details_json TEXT NOT NULL DEFAULT '{}',
      ip_address TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS agent_tasks (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
      assistant_id TEXT REFERENCES assistants(id) ON DELETE SET NULL,
      knowledge_base_id TEXT REFERENCES knowledge_bases(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      objective TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed')),
      deliverable_type TEXT NOT NULL DEFAULT 'Executive Deliverable',
      assigned_agents_json TEXT NOT NULL DEFAULT '[]',
      stages_json TEXT NOT NULL DEFAULT '[]',
      activity_log_json TEXT NOT NULL DEFAULT '[]',
      citations_json TEXT NOT NULL DEFAULT '[]',
      deliverable_markdown TEXT NOT NULL DEFAULT '',
      duration_ms INTEGER,
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_ws ON agent_tasks(workspace_id, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_members_user ON workspace_members(user_id);
    CREATE INDEX IF NOT EXISTS idx_projects_ws ON projects(workspace_id);
    CREATE INDEX IF NOT EXISTS idx_assistants_ws ON assistants(workspace_id);
    CREATE INDEX IF NOT EXISTS idx_chunks_kb ON document_chunks(knowledge_base_id);
    CREATE INDEX IF NOT EXISTS idx_runs_ws ON test_runs(workspace_id, started_at DESC);
    CREATE INDEX IF NOT EXISTS idx_results_run ON test_results(test_run_id);
    CREATE INDEX IF NOT EXISTS idx_usage_ws ON usage_events(workspace_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_ws ON audit_logs(workspace_id, created_at DESC);
  `);

  const cols = db.prepare("PRAGMA table_info(users)").all() as Array<{ name: string }>;
  const colNames = new Set(cols.map((c) => c.name));
  if (!colNames.has("oauth_sub")) {
    db.exec("ALTER TABLE users ADD COLUMN oauth_sub TEXT;");
  }
  if (!colNames.has("google_id")) {
    db.exec("ALTER TABLE users ADD COLUMN google_id TEXT;");
  }
  if (!colNames.has("photo_url")) {
    db.exec("ALTER TABLE users ADD COLUMN photo_url TEXT;");
  }
  if (!colNames.has("auth_provider")) {
    db.exec("ALTER TABLE users ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'password';");
  }
  if (!colNames.has("email_verified")) {
    db.exec("ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1;");
  }
}

export function writeAuditLog(params: {
  workspaceId: string | null;
  userId: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}): void {
  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO audit_logs (id, workspace_id, user_id, action, resource_type, resource_id, details_json, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      params.workspaceId,
      params.userId,
      params.action,
      params.resourceType,
      params.resourceId ?? null,
      JSON.stringify(params.details ?? {}),
      params.ipAddress ?? null
    );
  } catch {
    // Audit failures must not leak sensitive data
  }
}

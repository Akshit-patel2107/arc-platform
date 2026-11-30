-- ============================================================================
-- ARC Platform — Autonomous Workspace Tasks Schema
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.agent_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  assistant_id UUID REFERENCES public.assistants(id) ON DELETE SET NULL,
  knowledge_base_id UUID REFERENCES public.knowledge_bases(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  objective TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  deliverable_type TEXT NOT NULL DEFAULT 'Executive Deliverable',
  assigned_agents JSONB NOT NULL DEFAULT '[]'::jsonb,
  stages JSONB NOT NULL DEFAULT '[]'::jsonb,
  activity_log JSONB NOT NULL DEFAULT '[]'::jsonb,
  citations JSONB NOT NULL DEFAULT '[]'::jsonb,
  deliverable_markdown TEXT NOT NULL DEFAULT '',
  duration_ms INTEGER,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

ALTER TABLE public.agent_tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY agent_tasks_iso ON public.agent_tasks
  FOR ALL USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'admin', 'developer', 'member']));

CREATE INDEX IF NOT EXISTS idx_agent_tasks_ws ON public.agent_tasks(workspace_id, created_at DESC);

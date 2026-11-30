-- ============================================================================
-- ARC Platform — Row Level Security (RLS) & Workspace Isolation Policies
-- Ensures every workspace-owned record is strictly isolated to workspace members.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_workspace_member(ws_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members wm
    WHERE wm.workspace_id = ws_id
      AND wm.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.has_workspace_role(ws_id UUID, allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members wm
    WHERE wm.workspace_id = ws_id
      AND wm.user_id = auth.uid()
      AND wm.role = ANY(allowed_roles)
  );
$$;

-- Enable RLS on all tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.provider_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.model_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_bases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_endpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_suites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quality_passports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deployments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usage_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Users: own profile only
CREATE POLICY users_select_own ON public.users FOR SELECT USING (id = auth.uid());
CREATE POLICY users_update_own ON public.users FOR UPDATE USING (id = auth.uid());

-- Workspaces: members can read, owner/admin can update
CREATE POLICY workspaces_select ON public.workspaces FOR SELECT USING (public.is_workspace_member(id));
CREATE POLICY workspaces_insert ON public.workspaces FOR INSERT WITH CHECK (owner_id = auth.uid());
CREATE POLICY workspaces_update ON public.workspaces FOR UPDATE USING (public.has_workspace_role(id, ARRAY['owner', 'admin']));
CREATE POLICY workspaces_delete ON public.workspaces FOR DELETE USING (owner_id = auth.uid());

-- Workspace members
CREATE POLICY members_select ON public.workspace_members FOR SELECT USING (public.is_workspace_member(workspace_id));
CREATE POLICY members_manage ON public.workspace_members FOR ALL USING (public.has_workspace_role(workspace_id, ARRAY['owner', 'admin']));

-- Macro-like workspace isolation policies for standard tables
CREATE POLICY projects_iso ON public.projects FOR ALL USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'admin', 'developer', 'member']));
CREATE POLICY provider_conn_iso ON public.provider_connections FOR ALL USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'admin', 'developer']));
CREATE POLICY model_configs_iso ON public.model_configs FOR ALL USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'admin', 'developer', 'member']));
CREATE POLICY kb_iso ON public.knowledge_bases FOR ALL USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'admin', 'developer', 'member']));
CREATE POLICY assistants_iso ON public.assistants FOR ALL USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'admin', 'developer', 'member']));
CREATE POLICY kfiles_iso ON public.knowledge_files FOR ALL USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'admin', 'developer', 'member']));
CREATE POLICY chunks_iso ON public.document_chunks FOR ALL USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'admin', 'developer', 'member']));
CREATE POLICY conv_iso ON public.conversations FOR ALL USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.is_workspace_member(workspace_id));
CREATE POLICY msg_iso ON public.messages FOR ALL USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.is_workspace_member(workspace_id));
CREATE POLICY ext_ep_iso ON public.external_endpoints FOR ALL USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'admin', 'developer']));
CREATE POLICY suites_iso ON public.test_suites FOR ALL USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'admin', 'developer', 'member']));
CREATE POLICY cases_iso ON public.test_cases FOR ALL USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'admin', 'developer', 'member']));
CREATE POLICY runs_iso ON public.test_runs FOR ALL USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'admin', 'developer', 'member']));
CREATE POLICY results_iso ON public.test_results FOR ALL USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'admin', 'developer', 'member']));
CREATE POLICY passports_iso ON public.quality_passports FOR ALL USING (public.is_workspace_member(workspace_id) OR is_public = TRUE) WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'admin', 'developer', 'member']));
CREATE POLICY deployments_iso ON public.deployments FOR ALL USING (public.is_workspace_member(workspace_id)) WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'admin', 'developer']));
CREATE POLICY usage_iso ON public.usage_events FOR SELECT USING (public.is_workspace_member(workspace_id));
CREATE POLICY audit_iso ON public.audit_logs FOR SELECT USING (public.has_workspace_role(workspace_id, ARRAY['owner', 'admin']));

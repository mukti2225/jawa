-- The migration role owns these functions and must be allowed to bypass RLS.
CREATE ROLE jawir_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
--> statement-breakpoint
CREATE SCHEMA jawir_private;
--> statement-breakpoint
REVOKE ALL ON SCHEMA jawir_private FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public, jawir_private TO jawir_runtime;
--> statement-breakpoint
CREATE FUNCTION jawir_private.workspace_owner_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT id FROM public.profiles ORDER BY created_at, id LIMIT 1
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION jawir_private.workspace_owner_id() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION jawir_private.workspace_owner_id() TO jawir_runtime;
--> statement-breakpoint
-- The server validates the Neon Auth session and configured owner email before
-- calling this function. The lock serializes concurrent first logins.
CREATE FUNCTION jawir_private.initialize_owner(
  owner_id text, owner_email text, display_name text, timezone text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('jawir.initialize_owner', 0));
  IF EXISTS (SELECT FROM public.profiles) THEN
    RETURN;
  END IF;

  INSERT INTO public.profiles (id, email, display_name, timezone, ai_daily_limit)
    VALUES (owner_id, owner_email, display_name, timezone, 20);
  INSERT INTO public.activity_logs (owner_id, title, detail, category, engine, status, ai_calls_used)
    VALUES (owner_id, 'Personal workspace initialized',
            'Connected Neon PostgreSQL and verified single-owner profile.',
            'update', 'System', 'ok', 0);
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION jawir_private.initialize_owner(text, text, text, text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION jawir_private.initialize_owner(text, text, text, text) TO jawir_runtime;
--> statement-breakpoint
DO $$
DECLARE
  personal_table text;
BEGIN
  IF (SELECT count(*) FROM public.profiles) > 1 THEN
    RAISE EXCEPTION 'Expected at most one JAWIR profile before enabling RLS';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = current_user AND (rolbypassrls OR rolsuper)) THEN
    RAISE EXCEPTION 'JAWIR RLS migration requires an administrator with BYPASSRLS';
  END IF;

  ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;
  GRANT SELECT, UPDATE ON TABLE public.profiles TO jawir_runtime;
  CREATE POLICY jawir_owner ON public.profiles TO jawir_runtime
    USING (id = (SELECT jawir_private.workspace_owner_id()))
    WITH CHECK (id = (SELECT jawir_private.workspace_owner_id()));

  FOREACH personal_table IN ARRAY ARRAY[
    'action_proposals',
    'activity_logs',
    'agent_approvals',
    'agent_definitions',
    'agent_execution_events',
    'agent_handoffs',
    'agent_plans',
    'agent_runs',
    'agent_steps',
    'ai_usage',
    'background_jobs',
    'briefing_schedules',
    'briefings',
    'collaboration_artifacts',
    'collaboration_members',
    'collaboration_tasks',
    'collaboration_workflows',
    'conversations',
    'detected_patterns',
    'document_chunks',
    'drive_files',
    'external_events',
    'gmail_messages',
    'goal_deliverables',
    'goal_execution_checkpoints',
    'goal_execution_policies',
    'goal_milestones',
    'goal_plan_versions',
    'goal_relationships',
    'goal_work_items',
    'goals',
    'integrations',
    'intelligence_insights',
    'intelligence_rules',
    'job_executions',
    'job_locks',
    'knowledge_aliases',
    'knowledge_embeddings',
    'knowledge_entities',
    'knowledge_relationships',
    'knowledge_sources',
    'knowledge_suggestions',
    'mcp_servers',
    'mcp_tools',
    'memories',
    'messages',
    'multimodal_documents',
    'notification_deliveries',
    'notification_preferences',
    'notifications',
    'oauth_tokens',
    'observer_events',
    'projects',
    'push_subscriptions',
    'recommendation_feedback',
    'recommendation_preferences',
    'recommendations',
    'rule_execution_logs',
    'tasks',
    'visual_analyses'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', personal_table);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', personal_table);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO jawir_runtime', personal_table);
    EXECUTE format(
      'CREATE POLICY jawir_owner ON public.%I TO jawir_runtime
       USING (owner_id = (SELECT jawir_private.workspace_owner_id()))
       WITH CHECK (owner_id = (SELECT jawir_private.workspace_owner_id()))',
      personal_table
    );
  END LOOP;
END;
$$;

CREATE TABLE "agent_handoffs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"workflow_id" uuid NOT NULL,
	"from_task_id" uuid,
	"from_agent_id" text NOT NULL,
	"to_agent_id" text NOT NULL,
	"relevant_output" text NOT NULL,
	"verified_facts" text[] DEFAULT '{}'::text[] NOT NULL,
	"assumptions" text[] DEFAULT '{}'::text[] NOT NULL,
	"remaining_questions" text[] DEFAULT '{}'::text[] NOT NULL,
	"known_limitations" text[] DEFAULT '{}'::text[] NOT NULL,
	"expected_next_action" text NOT NULL,
	"source_references" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "collaboration_artifacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"workflow_id" uuid NOT NULL,
	"producing_agent_id" text NOT NULL,
	"access_scope" text DEFAULT 'workflow_members' NOT NULL,
	"title" text NOT NULL,
	"content" text NOT NULL,
	"source_references" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "collaboration_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"workflow_id" uuid NOT NULL,
	"agent_id" text NOT NULL,
	"agent_name" text NOT NULL,
	"role_summary" text NOT NULL,
	"allowed_tools" text[] DEFAULT '{}'::text[] NOT NULL,
	"allowed_data_sources" text[] DEFAULT '{}'::text[] NOT NULL,
	"order_index" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "collaboration_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"workflow_id" uuid NOT NULL,
	"order_index" integer NOT NULL,
	"assigned_agent_id" text NOT NULL,
	"title" text NOT NULL,
	"objective" text NOT NULL,
	"depends_on_indices" integer[] DEFAULT '{}'::int[] NOT NULL,
	"parallel_group" text,
	"allowed_capabilities" text[] DEFAULT '{}'::text[] NOT NULL,
	"allowed_tools" text[] DEFAULT '{}'::text[] NOT NULL,
	"expected_output" text NOT NULL,
	"ai_budget" integer DEFAULT 2 NOT NULL,
	"ai_calls_used" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"checkpoint_step_index" integer DEFAULT -1 NOT NULL,
	"output_summary" text,
	"sanitized_output" jsonb DEFAULT 'null'::jsonb,
	"source_references" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"error_message" text,
	"idempotency_key" text NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "collaboration_workflows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"goal_id" uuid,
	"title" text NOT NULL,
	"objective" text NOT NULL,
	"scenario" text NOT NULL,
	"execution_mode" text DEFAULT 'sequential' NOT NULL,
	"status" text DEFAULT 'awaiting_approval' NOT NULL,
	"plan_approved" boolean DEFAULT false NOT NULL,
	"plan_version" integer DEFAULT 1 NOT NULL,
	"success_criteria" text[] DEFAULT '{}'::text[] NOT NULL,
	"max_agents" integer DEFAULT 3 NOT NULL,
	"max_parallel_tasks" integer DEFAULT 2 NOT NULL,
	"max_ai_budget" integer DEFAULT 6 NOT NULL,
	"ai_calls_used" integer DEFAULT 0 NOT NULL,
	"max_steps" integer DEFAULT 10 NOT NULL,
	"steps_executed" integer DEFAULT 0 NOT NULL,
	"refinement_count" integer DEFAULT 0 NOT NULL,
	"replan_count" integer DEFAULT 0 NOT NULL,
	"aggregated_result" text,
	"evaluation_summary" text,
	"conflicts_detected" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"idempotency_key" text NOT NULL,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agent_handoffs" ADD CONSTRAINT "agent_handoffs_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_handoffs" ADD CONSTRAINT "agent_handoffs_workflow_id_collaboration_workflows_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."collaboration_workflows"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_handoffs" ADD CONSTRAINT "agent_handoffs_from_task_id_collaboration_tasks_id_fk" FOREIGN KEY ("from_task_id") REFERENCES "public"."collaboration_tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collaboration_artifacts" ADD CONSTRAINT "collaboration_artifacts_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collaboration_artifacts" ADD CONSTRAINT "collaboration_artifacts_workflow_id_collaboration_workflows_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."collaboration_workflows"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collaboration_members" ADD CONSTRAINT "collaboration_members_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collaboration_members" ADD CONSTRAINT "collaboration_members_workflow_id_collaboration_workflows_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."collaboration_workflows"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collaboration_tasks" ADD CONSTRAINT "collaboration_tasks_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collaboration_tasks" ADD CONSTRAINT "collaboration_tasks_workflow_id_collaboration_workflows_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."collaboration_workflows"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collaboration_workflows" ADD CONSTRAINT "collaboration_workflows_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collaboration_workflows" ADD CONSTRAINT "collaboration_workflows_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_handoffs_wf_idx" ON "agent_handoffs" USING btree ("workflow_id");--> statement-breakpoint
CREATE INDEX "collaboration_artifacts_wf_idx" ON "collaboration_artifacts" USING btree ("workflow_id");--> statement-breakpoint
CREATE INDEX "collaboration_members_wf_idx" ON "collaboration_members" USING btree ("workflow_id","order_index");--> statement-breakpoint
CREATE UNIQUE INDEX "collaboration_tasks_owner_idemp_idx" ON "collaboration_tasks" USING btree ("owner_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "collaboration_tasks_wf_status_idx" ON "collaboration_tasks" USING btree ("workflow_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "collaboration_workflows_owner_idemp_idx" ON "collaboration_workflows" USING btree ("owner_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "collaboration_workflows_owner_status_idx" ON "collaboration_workflows" USING btree ("owner_id","status");
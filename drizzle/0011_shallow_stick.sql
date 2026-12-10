CREATE TABLE "goal_deliverables" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"goal_id" uuid NOT NULL,
	"milestone_id" uuid,
	"work_item_id" uuid,
	"deliverable_type" text NOT NULL,
	"title" text NOT NULL,
	"content" text NOT NULL,
	"source_references" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"generation_method" text DEFAULT 'deterministic' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"review_status" text DEFAULT 'pending_review' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goal_execution_checkpoints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"goal_id" uuid NOT NULL,
	"work_item_id" uuid NOT NULL,
	"agent_run_id" uuid,
	"last_completed_step_index" integer DEFAULT -1 NOT NULL,
	"next_step_index" integer DEFAULT 0 NOT NULL,
	"collected_results" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" text DEFAULT 'paused' NOT NULL,
	"lease_owner" text,
	"lease_expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goal_execution_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"goal_id" uuid NOT NULL,
	"mode" text DEFAULT 'manual' NOT NULL,
	"scheduled_enabled" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp with time zone,
	"allowed_capabilities" text[] DEFAULT '{}'::text[] NOT NULL,
	"frequency_minutes" integer DEFAULT 1440 NOT NULL,
	"ai_budget_per_run" integer DEFAULT 3 NOT NULL,
	"max_run_count" integer DEFAULT 5 NOT NULL,
	"runs_executed" integer DEFAULT 0 NOT NULL,
	"max_replans_per_run" integer DEFAULT 1 NOT NULL,
	"last_scheduled_run_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goal_milestones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"goal_id" uuid NOT NULL,
	"order_index" integer NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"success_indicator" text DEFAULT '' NOT NULL,
	"depends_on_indices" integer[] DEFAULT '{}'::int[] NOT NULL,
	"target_date" timestamp with time zone,
	"priority" text DEFAULT 'medium' NOT NULL,
	"weight" integer DEFAULT 1 NOT NULL,
	"completion_evidence" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goal_plan_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"goal_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"change_summary" text NOT NULL,
	"plan_snapshot" jsonb NOT NULL,
	"approved_by_owner" boolean DEFAULT false NOT NULL,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goal_work_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"goal_id" uuid NOT NULL,
	"milestone_id" uuid NOT NULL,
	"order_index" integer NOT NULL,
	"title" text NOT NULL,
	"objective" text NOT NULL,
	"agent_id" text NOT NULL,
	"required_capabilities" text[] DEFAULT '{}'::text[] NOT NULL,
	"allowed_tools" text[] DEFAULT '{}'::text[] NOT NULL,
	"required_inputs" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"expected_output" text DEFAULT '' NOT NULL,
	"deliverable_type" text DEFAULT 'project_analysis' NOT NULL,
	"depends_on_indices" integer[] DEFAULT '{}'::int[] NOT NULL,
	"requires_approval" boolean DEFAULT false NOT NULL,
	"max_steps" integer DEFAULT 5 NOT NULL,
	"estimated_ai_budget" integer DEFAULT 1 NOT NULL,
	"stop_conditions" text[] DEFAULT '{}'::text[] NOT NULL,
	"idempotency_key" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"last_run_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "goals" ADD COLUMN "context_reason" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "goals" ADD COLUMN "priority" text DEFAULT 'medium' NOT NULL;--> statement-breakpoint
ALTER TABLE "goals" ADD COLUMN "success_criteria" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "goals" ADD COLUMN "selected_agent_id" text DEFAULT 'jawir_general' NOT NULL;--> statement-breakpoint
ALTER TABLE "goals" ADD COLUMN "execution_policy_mode" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "goals" ADD COLUMN "plan_approved" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "goals" ADD COLUMN "plan_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "goals" ADD COLUMN "config_version" text DEFAULT '1.0.0' NOT NULL;--> statement-breakpoint
ALTER TABLE "goals" ADD COLUMN "completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "goal_deliverables" ADD CONSTRAINT "goal_deliverables_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_deliverables" ADD CONSTRAINT "goal_deliverables_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_deliverables" ADD CONSTRAINT "goal_deliverables_milestone_id_goal_milestones_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."goal_milestones"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_deliverables" ADD CONSTRAINT "goal_deliverables_work_item_id_goal_work_items_id_fk" FOREIGN KEY ("work_item_id") REFERENCES "public"."goal_work_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_execution_checkpoints" ADD CONSTRAINT "goal_execution_checkpoints_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_execution_checkpoints" ADD CONSTRAINT "goal_execution_checkpoints_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_execution_checkpoints" ADD CONSTRAINT "goal_execution_checkpoints_work_item_id_goal_work_items_id_fk" FOREIGN KEY ("work_item_id") REFERENCES "public"."goal_work_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_execution_checkpoints" ADD CONSTRAINT "goal_execution_checkpoints_agent_run_id_agent_runs_id_fk" FOREIGN KEY ("agent_run_id") REFERENCES "public"."agent_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_execution_policies" ADD CONSTRAINT "goal_execution_policies_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_execution_policies" ADD CONSTRAINT "goal_execution_policies_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_milestones" ADD CONSTRAINT "goal_milestones_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_milestones" ADD CONSTRAINT "goal_milestones_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_plan_versions" ADD CONSTRAINT "goal_plan_versions_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_plan_versions" ADD CONSTRAINT "goal_plan_versions_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_work_items" ADD CONSTRAINT "goal_work_items_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_work_items" ADD CONSTRAINT "goal_work_items_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_work_items" ADD CONSTRAINT "goal_work_items_milestone_id_goal_milestones_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."goal_milestones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "goal_deliverables_goal_created_idx" ON "goal_deliverables" USING btree ("goal_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "goal_checkpoints_work_item_idx" ON "goal_execution_checkpoints" USING btree ("work_item_id");--> statement-breakpoint
CREATE INDEX "goal_checkpoints_owner_status_idx" ON "goal_execution_checkpoints" USING btree ("owner_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "goal_execution_policies_goal_idx" ON "goal_execution_policies" USING btree ("goal_id");--> statement-breakpoint
CREATE INDEX "goal_milestones_goal_order_idx" ON "goal_milestones" USING btree ("goal_id","order_index");--> statement-breakpoint
CREATE UNIQUE INDEX "goal_plan_versions_goal_version_idx" ON "goal_plan_versions" USING btree ("goal_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "goal_work_items_owner_idempotency_idx" ON "goal_work_items" USING btree ("owner_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "goal_work_items_goal_status_idx" ON "goal_work_items" USING btree ("goal_id","status");
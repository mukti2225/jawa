CREATE TABLE "agent_approvals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"run_id" uuid NOT NULL,
	"step_index" integer NOT NULL,
	"action_type" text NOT NULL,
	"target_resource" text NOT NULL,
	"preview_summary" text NOT NULL,
	"reason" text NOT NULL,
	"expected_side_effects" text NOT NULL,
	"params" jsonb NOT NULL,
	"params_hash" text NOT NULL,
	"plan_hash" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"resolved_at" timestamp with time zone,
	"execution_result" text,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_definitions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"agent_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"version" text DEFAULT '1.0.0' NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"daily_run_limit" integer DEFAULT 3 NOT NULL,
	"per_run_ai_limit" integer DEFAULT 4 NOT NULL,
	"max_steps" integer DEFAULT 5 NOT NULL,
	"max_retries" integer DEFAULT 1 NOT NULL,
	"max_replans" integer DEFAULT 1 NOT NULL,
	"allowed_capabilities" text[] DEFAULT '{}'::text[] NOT NULL,
	"allowed_tools" text[] DEFAULT '{}'::text[] NOT NULL,
	"approval_policy" text DEFAULT 'confirm_mutations' NOT NULL,
	"emergency_paused" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_execution_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"run_id" uuid NOT NULL,
	"event_type" text NOT NULL,
	"summary" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"run_id" uuid NOT NULL,
	"success_criteria" text[] NOT NULL,
	"required_context" text[] NOT NULL,
	"steps" jsonb NOT NULL,
	"stop_conditions" text[] NOT NULL,
	"plan_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"agent_id" text NOT NULL,
	"agent_version" text DEFAULT '1.0.0' NOT NULL,
	"objective" text NOT NULL,
	"intent_type" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"ai_calls_used" integer DEFAULT 0 NOT NULL,
	"steps_executed" integer DEFAULT 0 NOT NULL,
	"replan_count" integer DEFAULT 0 NOT NULL,
	"current_step_index" integer DEFAULT 0 NOT NULL,
	"outcome_summary" text,
	"failure_reason" text,
	"evaluation_result" jsonb DEFAULT 'null'::jsonb,
	"idempotency_key" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_steps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"run_id" uuid NOT NULL,
	"step_index" integer NOT NULL,
	"title" text NOT NULL,
	"tool_id" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"sanitized_result_ref" jsonb DEFAULT 'null'::jsonb,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"duration_ms" integer DEFAULT 0 NOT NULL,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agent_approvals" ADD CONSTRAINT "agent_approvals_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_approvals" ADD CONSTRAINT "agent_approvals_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_definitions" ADD CONSTRAINT "agent_definitions_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_execution_events" ADD CONSTRAINT "agent_execution_events_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_execution_events" ADD CONSTRAINT "agent_execution_events_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_plans" ADD CONSTRAINT "agent_plans_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_plans" ADD CONSTRAINT "agent_plans_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_steps" ADD CONSTRAINT "agent_steps_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_steps" ADD CONSTRAINT "agent_steps_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_approvals_owner_idempotency_idx" ON "agent_approvals" USING btree ("owner_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "agent_approvals_run_status_idx" ON "agent_approvals" USING btree ("run_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_definitions_owner_agent_idx" ON "agent_definitions" USING btree ("owner_id","agent_id");--> statement-breakpoint
CREATE INDEX "agent_execution_events_run_idx" ON "agent_execution_events" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "agent_plans_run_idx" ON "agent_plans" USING btree ("run_id");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_runs_owner_idempotency_idx" ON "agent_runs" USING btree ("owner_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "agent_runs_owner_status_created_idx" ON "agent_runs" USING btree ("owner_id","status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_steps_run_index_idx" ON "agent_steps" USING btree ("run_id","step_index");
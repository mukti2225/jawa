CREATE TABLE "background_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"job_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"interval_minutes" integer DEFAULT 30 NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"timeout_ms" integer DEFAULT 15000 NOT NULL,
	"max_retries" integer DEFAULT 3 NOT NULL,
	"status" text DEFAULT 'idle' NOT NULL,
	"last_run_at" timestamp with time zone,
	"last_success_at" timestamp with time zone,
	"next_run_at" timestamp with time zone DEFAULT now() NOT NULL,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"last_error_code" text,
	"last_summary" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_executions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"job_id" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"trigger" text DEFAULT 'scheduler' NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"attempt_count" integer DEFAULT 1 NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"duration_ms" integer DEFAULT 0 NOT NULL,
	"error_code" text,
	"sanitized_summary" text DEFAULT '' NOT NULL,
	"next_retry_at" timestamp with time zone,
	"ai_calls_used" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_locks" (
	"lock_key" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"holder_id" text NOT NULL,
	"acquired_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "background_jobs" ADD CONSTRAINT "background_jobs_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_executions" ADD CONSTRAINT "job_executions_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_locks" ADD CONSTRAINT "job_locks_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "background_jobs_owner_job_idx" ON "background_jobs" USING btree ("owner_id","job_id");--> statement-breakpoint
CREATE INDEX "background_jobs_due_idx" ON "background_jobs" USING btree ("owner_id","enabled","next_run_at");--> statement-breakpoint
CREATE UNIQUE INDEX "job_executions_idempotency_idx" ON "job_executions" USING btree ("owner_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "job_executions_owner_started_idx" ON "job_executions" USING btree ("owner_id","started_at");--> statement-breakpoint
CREATE INDEX "job_locks_expires_idx" ON "job_locks" USING btree ("expires_at");
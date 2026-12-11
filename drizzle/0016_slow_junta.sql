CREATE TABLE "visual_analyses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"conversation_id" uuid,
	"agent_run_id" uuid,
	"project_id" uuid,
	"analysis_mode" text NOT NULL,
	"agent_id" text DEFAULT 'general_agent' NOT NULL,
	"prompt" text NOT NULL,
	"attachments_meta" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"result_structured" jsonb NOT NULL,
	"source_references" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tokens_used" integer DEFAULT 0 NOT NULL,
	"retention_policy" text DEFAULT 'metadata_only' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "visual_analyses" ADD CONSTRAINT "visual_analyses_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visual_analyses" ADD CONSTRAINT "visual_analyses_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visual_analyses" ADD CONSTRAINT "visual_analyses_agent_run_id_agent_runs_id_fk" FOREIGN KEY ("agent_run_id") REFERENCES "public"."agent_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visual_analyses" ADD CONSTRAINT "visual_analyses_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "visual_analyses_owner_created_idx" ON "visual_analyses" USING btree ("owner_id","created_at");
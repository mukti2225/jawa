CREATE TABLE "intelligence_insights" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"source" text NOT NULL,
	"rule_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"priority" text DEFAULT 'medium' NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"related_resource_type" text,
	"related_resource_id" text,
	"related_url" text,
	"dedup_key" text NOT NULL,
	"snoozed_until" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "intelligence_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"rule_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"source" text NOT NULL,
	"priority" text DEFAULT 'medium' NOT NULL,
	"output_type" text DEFAULT 'insight' NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"last_executed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "observer_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"source" text NOT NULL,
	"event_type" text NOT NULL,
	"resource_type" text NOT NULL,
	"resource_id" text NOT NULL,
	"dedup_key" text NOT NULL,
	"title" text NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"payload" jsonb,
	"occurred_at" timestamp with time zone NOT NULL,
	"observed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rule_execution_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"trigger" text DEFAULT 'manual' NOT NULL,
	"rules_evaluated" integer DEFAULT 0 NOT NULL,
	"events_observed" integer DEFAULT 0 NOT NULL,
	"insights_created" integer DEFAULT 0 NOT NULL,
	"insights_updated" integer DEFAULT 0 NOT NULL,
	"insights_resolved" integer DEFAULT 0 NOT NULL,
	"ai_calls_used" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'ok' NOT NULL,
	"error_message" text,
	"duration_ms" integer DEFAULT 0 NOT NULL,
	"executed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "intelligence_insights" ADD CONSTRAINT "intelligence_insights_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intelligence_rules" ADD CONSTRAINT "intelligence_rules_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "observer_events" ADD CONSTRAINT "observer_events_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_execution_logs" ADD CONSTRAINT "rule_execution_logs_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "intelligence_insights_dedup_idx" ON "intelligence_insights" USING btree ("owner_id","dedup_key");--> statement-breakpoint
CREATE INDEX "intelligence_insights_owner_status_idx" ON "intelligence_insights" USING btree ("owner_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "intelligence_rules_owner_rule_idx" ON "intelligence_rules" USING btree ("owner_id","rule_id");--> statement-breakpoint
CREATE UNIQUE INDEX "observer_events_dedup_idx" ON "observer_events" USING btree ("owner_id","dedup_key");--> statement-breakpoint
CREATE INDEX "observer_events_owner_observed_idx" ON "observer_events" USING btree ("owner_id","observed_at");--> statement-breakpoint
CREATE INDEX "rule_execution_logs_owner_executed_idx" ON "rule_execution_logs" USING btree ("owner_id","executed_at");
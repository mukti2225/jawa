CREATE TABLE "briefing_schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"briefing_type" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"ai_enabled" boolean DEFAULT false NOT NULL,
	"local_time" text DEFAULT '07:00' NOT NULL,
	"day_of_week" integer,
	"daily_ai_budget" integer DEFAULT 2 NOT NULL,
	"last_generated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "briefings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"briefing_type" text NOT NULL,
	"reporting_period" text NOT NULL,
	"scheduled_for" timestamp with time zone NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"headline" text NOT NULL,
	"deterministic_summary" text NOT NULL,
	"ai_summary" text,
	"mode" text DEFAULT 'deterministic' NOT NULL,
	"source_data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"source_references" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"data_freshness" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" text DEFAULT 'completed' NOT NULL,
	"ai_usage_meta" jsonb DEFAULT '{"provider":null,"model":null,"tokens":0,"aiCallsUsed":0}'::jsonb NOT NULL,
	"context_hash" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "briefing_schedules" ADD CONSTRAINT "briefing_schedules_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "briefings" ADD CONSTRAINT "briefings_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "briefing_schedules_owner_type_idx" ON "briefing_schedules" USING btree ("owner_id","briefing_type");--> statement-breakpoint
CREATE UNIQUE INDEX "briefings_owner_idempotency_idx" ON "briefings" USING btree ("owner_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "briefings_owner_generated_idx" ON "briefings" USING btree ("owner_id","generated_at");
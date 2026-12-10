ALTER TABLE "profiles" ALTER COLUMN "ai_daily_limit" SET DEFAULT 400;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD COLUMN "agent_id" text;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD COLUMN "execution_mode" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "ai_requests_per_minute" integer DEFAULT 12 NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "ai_tokens_per_minute" integer DEFAULT 200000 NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "ai_max_concurrent_requests" integer DEFAULT 2 NOT NULL;
ALTER TABLE "agent_definitions" ADD COLUMN "context_permissions" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_definitions" ADD COLUMN "supported_objectives" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_definitions" ADD COLUMN "risk_policy" text DEFAULT 'read_and_confirm_mutations' NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "selection_mode" text DEFAULT 'auto' NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "selection_reason" text;
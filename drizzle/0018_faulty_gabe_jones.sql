ALTER TABLE "messages" ADD COLUMN "content_parts" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "source_citations" jsonb DEFAULT '[]'::jsonb NOT NULL;
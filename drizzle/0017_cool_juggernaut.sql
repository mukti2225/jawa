CREATE TABLE "document_chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"document_id" uuid NOT NULL,
	"chunk_index" integer NOT NULL,
	"section_label" text NOT NULL,
	"content" text NOT NULL,
	"token_estimate" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "multimodal_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"project_id" uuid,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"document_kind" text DEFAULT 'text' NOT NULL,
	"size_bytes" integer NOT NULL,
	"content_hash" text NOT NULL,
	"chunk_count" integer DEFAULT 0 NOT NULL,
	"spreadsheet_summary" jsonb DEFAULT 'null'::jsonb,
	"status" text DEFAULT 'processed' NOT NULL,
	"ai_processing_allowed" boolean DEFAULT true NOT NULL,
	"retention_policy" text DEFAULT 'extracted_only' NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "document_chunks" ADD CONSTRAINT "document_chunks_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_chunks" ADD CONSTRAINT "document_chunks_document_id_multimodal_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."multimodal_documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "multimodal_documents" ADD CONSTRAINT "multimodal_documents_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "multimodal_documents" ADD CONSTRAINT "multimodal_documents_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "document_chunks_doc_idx" ON "document_chunks" USING btree ("document_id","chunk_index");--> statement-breakpoint
CREATE INDEX "multimodal_docs_owner_created_idx" ON "multimodal_documents" USING btree ("owner_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "multimodal_docs_owner_hash_uidx" ON "multimodal_documents" USING btree ("owner_id","content_hash");
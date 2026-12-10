CREATE TABLE "knowledge_aliases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"alias" text NOT NULL,
	"normalized_alias" text NOT NULL,
	"source_type" text DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge_embeddings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"memory_id" uuid,
	"entity_id" uuid,
	"model_identifier" text NOT NULL,
	"dimensions" integer NOT NULL,
	"content_hash" text NOT NULL,
	"vector_data" jsonb,
	"ai_processing_allowed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge_entities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"entity_type" text NOT NULL,
	"canonical_name" text NOT NULL,
	"normalized_name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"linked_resource_type" text,
	"linked_resource_id" text,
	"verification_status" text DEFAULT 'source_backed' NOT NULL,
	"sensitivity" text DEFAULT 'normal' NOT NULL,
	"access_scope" text DEFAULT 'agents_allowed' NOT NULL,
	"ai_processing_allowed" boolean DEFAULT true NOT NULL,
	"merged_into_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge_relationships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"source_entity_id" uuid NOT NULL,
	"target_entity_id" uuid NOT NULL,
	"relationship_type" text NOT NULL,
	"evidence" text DEFAULT '' NOT NULL,
	"generation_method" text DEFAULT 'deterministic' NOT NULL,
	"verification_status" text DEFAULT 'source_backed' NOT NULL,
	"access_scope" text DEFAULT 'agents_allowed' NOT NULL,
	"ai_processing_allowed" boolean DEFAULT true NOT NULL,
	"valid_from" timestamp with time zone DEFAULT now() NOT NULL,
	"valid_until" timestamp with time zone,
	"superseded_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"entity_id" uuid,
	"relationship_id" uuid,
	"memory_id" uuid,
	"source_type" text NOT NULL,
	"source_id" text NOT NULL,
	"source_title" text NOT NULL,
	"excerpt" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge_suggestions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"suggestion_type" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"source_agent_id" text,
	"confidence_note" text DEFAULT 'Saran deterministik' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "memories" ADD COLUMN "memory_type" text DEFAULT 'semantic' NOT NULL;--> statement-breakpoint
ALTER TABLE "memories" ADD COLUMN "provenance" text DEFAULT 'Input manual pemilik' NOT NULL;--> statement-breakpoint
ALTER TABLE "memories" ADD COLUMN "verification_status" text DEFAULT 'confirmed' NOT NULL;--> statement-breakpoint
ALTER TABLE "memories" ADD COLUMN "access_scope" text DEFAULT 'agents_allowed' NOT NULL;--> statement-breakpoint
ALTER TABLE "memories" ADD COLUMN "ai_processing_allowed" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "memories" ADD COLUMN "retention_policy" text DEFAULT 'permanent' NOT NULL;--> statement-breakpoint
ALTER TABLE "memories" ADD COLUMN "valid_from" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "memories" ADD COLUMN "valid_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "memories" ADD COLUMN "superseded_by" uuid;--> statement-breakpoint
ALTER TABLE "knowledge_aliases" ADD CONSTRAINT "knowledge_aliases_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_aliases" ADD CONSTRAINT "knowledge_aliases_entity_id_knowledge_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."knowledge_entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_embeddings" ADD CONSTRAINT "knowledge_embeddings_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_embeddings" ADD CONSTRAINT "knowledge_embeddings_memory_id_memories_id_fk" FOREIGN KEY ("memory_id") REFERENCES "public"."memories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_embeddings" ADD CONSTRAINT "knowledge_embeddings_entity_id_knowledge_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."knowledge_entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_entities" ADD CONSTRAINT "knowledge_entities_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_relationships" ADD CONSTRAINT "knowledge_relationships_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_relationships" ADD CONSTRAINT "knowledge_relationships_source_entity_id_knowledge_entities_id_fk" FOREIGN KEY ("source_entity_id") REFERENCES "public"."knowledge_entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_relationships" ADD CONSTRAINT "knowledge_relationships_target_entity_id_knowledge_entities_id_fk" FOREIGN KEY ("target_entity_id") REFERENCES "public"."knowledge_entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_sources" ADD CONSTRAINT "knowledge_sources_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_sources" ADD CONSTRAINT "knowledge_sources_entity_id_knowledge_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."knowledge_entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_sources" ADD CONSTRAINT "knowledge_sources_relationship_id_knowledge_relationships_id_fk" FOREIGN KEY ("relationship_id") REFERENCES "public"."knowledge_relationships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_sources" ADD CONSTRAINT "knowledge_sources_memory_id_memories_id_fk" FOREIGN KEY ("memory_id") REFERENCES "public"."memories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_suggestions" ADD CONSTRAINT "knowledge_suggestions_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "knowledge_aliases_entity_idx" ON "knowledge_aliases" USING btree ("entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_aliases_owner_entity_norm_uidx" ON "knowledge_aliases" USING btree ("owner_id","entity_id","normalized_alias");--> statement-breakpoint
CREATE INDEX "knowledge_embeddings_memory_idx" ON "knowledge_embeddings" USING btree ("memory_id");--> statement-breakpoint
CREATE INDEX "knowledge_embeddings_entity_idx" ON "knowledge_embeddings" USING btree ("entity_id");--> statement-breakpoint
CREATE INDEX "knowledge_entities_owner_type_idx" ON "knowledge_entities" USING btree ("owner_id","entity_type");--> statement-breakpoint
CREATE INDEX "knowledge_entities_owner_norm_idx" ON "knowledge_entities" USING btree ("owner_id","normalized_name");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_entities_owner_resource_uidx" ON "knowledge_entities" USING btree ("owner_id","linked_resource_type","linked_resource_id");--> statement-breakpoint
CREATE INDEX "knowledge_rel_owner_src_idx" ON "knowledge_relationships" USING btree ("owner_id","source_entity_id");--> statement-breakpoint
CREATE INDEX "knowledge_rel_owner_tgt_idx" ON "knowledge_relationships" USING btree ("owner_id","target_entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_rel_active_triple_uidx" ON "knowledge_relationships" USING btree ("owner_id","source_entity_id","target_entity_id","relationship_type");--> statement-breakpoint
CREATE INDEX "knowledge_sources_entity_idx" ON "knowledge_sources" USING btree ("entity_id");--> statement-breakpoint
CREATE INDEX "knowledge_sources_rel_idx" ON "knowledge_sources" USING btree ("relationship_id");--> statement-breakpoint
CREATE INDEX "knowledge_sources_memory_idx" ON "knowledge_sources" USING btree ("memory_id");--> statement-breakpoint
CREATE INDEX "knowledge_suggestions_owner_status_idx" ON "knowledge_suggestions" USING btree ("owner_id","status");--> statement-breakpoint
CREATE INDEX "memories_owner_type_idx" ON "memories" USING btree ("owner_id","memory_type");--> statement-breakpoint
CREATE INDEX "memories_owner_status_idx" ON "memories" USING btree ("owner_id","verification_status");
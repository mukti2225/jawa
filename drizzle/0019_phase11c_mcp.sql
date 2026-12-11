CREATE TABLE "mcp_servers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"server_key" text NOT NULL,
	"display_name" text NOT NULL,
	"endpoint_url" text NOT NULL,
	"provider" text DEFAULT 'custom_remote' NOT NULL,
	"transport" text DEFAULT 'streamable_http' NOT NULL,
	"auth_type" text DEFAULT 'none' NOT NULL,
	"encrypted_credential" text,
	"connection_status" text DEFAULT 'disconnected' NOT NULL,
	"protocol_version" text,
	"discovered_capabilities" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"cost_classification" text DEFAULT 'free_rp0' NOT NULL,
	"allow_paid" boolean DEFAULT false NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"last_connected_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mcp_tools" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"server_id" uuid NOT NULL,
	"namespaced_tool_id" text NOT NULL,
	"tool_name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"input_schema_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"output_schema_json" jsonb,
	"schema_fingerprint" text NOT NULL,
	"risk_classification" text DEFAULT 'unknown_risk' NOT NULL,
	"approved" boolean DEFAULT false NOT NULL,
	"approved_at" timestamp with time zone,
	"enabled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "mcp_servers" ADD CONSTRAINT "mcp_servers_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_tools" ADD CONSTRAINT "mcp_tools_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_tools" ADD CONSTRAINT "mcp_tools_server_id_mcp_servers_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."mcp_servers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "mcp_servers_owner_key_uidx" ON "mcp_servers" USING btree ("owner_id","server_key");--> statement-breakpoint
CREATE INDEX "mcp_servers_owner_enabled_idx" ON "mcp_servers" USING btree ("owner_id","enabled");--> statement-breakpoint
CREATE UNIQUE INDEX "mcp_tools_server_name_uidx" ON "mcp_tools" USING btree ("server_id","tool_name");--> statement-breakpoint
CREATE INDEX "mcp_tools_owner_enabled_idx" ON "mcp_tools" USING btree ("owner_id","enabled","approved");
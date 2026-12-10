CREATE TABLE "notification_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"notification_id" uuid NOT NULL,
	"subscription_id" uuid,
	"channel" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"next_retry_at" timestamp with time zone,
	"error_code" text,
	"sanitized_error" text,
	"idempotency_key" text NOT NULL,
	"delivered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_preferences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"in_app_enabled" boolean DEFAULT true NOT NULL,
	"web_push_enabled" boolean DEFAULT true NOT NULL,
	"timezone" text DEFAULT 'Asia/Jakarta' NOT NULL,
	"quiet_hours_start" text DEFAULT '23:00' NOT NULL,
	"quiet_hours_end" text DEFAULT '07:00' NOT NULL,
	"min_push_priority" text DEFAULT 'high' NOT NULL,
	"max_non_urgent_push_per_day" integer DEFAULT 5 NOT NULL,
	"disabled_categories" text[] DEFAULT '{}'::text[] NOT NULL,
	"daily_briefing_enabled" boolean DEFAULT true NOT NULL,
	"deadline_reminders_enabled" boolean DEFAULT true NOT NULL,
	"calendar_reminders_enabled" boolean DEFAULT true NOT NULL,
	"recommendation_notifications_enabled" boolean DEFAULT true NOT NULL,
	"system_alerts_enabled" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"category" text NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"priority" text DEFAULT 'medium' NOT NULL,
	"source_type" text NOT NULL,
	"source_id" text,
	"related_url" text DEFAULT '/' NOT NULL,
	"delivery_status" text DEFAULT 'pending' NOT NULL,
	"read_at" timestamp with time zone,
	"dismissed_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"deduplication_key" text NOT NULL,
	"group_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"device_label" text DEFAULT 'Browser Device' NOT NULL,
	"user_agent" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"failure_count" integer DEFAULT 0 NOT NULL,
	"last_success_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_notification_id_notifications_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."notifications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_subscription_id_push_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."push_subscriptions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "notification_deliveries_owner_idempotency_idx" ON "notification_deliveries" USING btree ("owner_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "notification_deliveries_status_retry_idx" ON "notification_deliveries" USING btree ("owner_id","status","next_retry_at");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_preferences_owner_idx" ON "notification_preferences" USING btree ("owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_owner_dedupe_idx" ON "notifications" USING btree ("owner_id","deduplication_key");--> statement-breakpoint
CREATE INDEX "notifications_owner_status_created_idx" ON "notifications" USING btree ("owner_id","delivery_status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "push_subscriptions_owner_endpoint_idx" ON "push_subscriptions" USING btree ("owner_id","endpoint");--> statement-breakpoint
CREATE INDEX "push_subscriptions_owner_status_idx" ON "push_subscriptions" USING btree ("owner_id","status");
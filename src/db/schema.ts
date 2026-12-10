import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export interface PendingActionData {
  id: string;
  toolName: "proposeCreateTask" | "proposeCompleteTask" | "proposeCreateMemory";
  actionLabel: string;
  target: string;
  impact: string;
  payload: Record<string, unknown>;
  status: "pending" | "confirmed" | "dismissed";
}

export const profiles = pgTable("profiles", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  displayName: text("display_name").notNull(),
  timezone: text("timezone").notNull().default("Asia/Jakarta"),
  themePreference: text("theme_preference").notNull().default("dark"),
  aiDailyLimit: integer("ai_daily_limit").notNull().default(20),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    summary: text("summary").notNull().default(""),
    status: text("status").notNull().default("Active"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("projects_owner_idx").on(table.ownerId)]
);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "cascade",
    }),
    title: text("title").notNull(),
    completed: boolean("completed").notNull().default(false),
    isPriority: boolean("is_priority").notNull().default(false),
    dueAt: timestamp("due_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("tasks_owner_idx").on(table.ownerId),
    index("tasks_project_idx").on(table.projectId),
  ]
);

export const memories = pgTable(
  "memories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    content: text("content").notNull(),
    tags: text("tags")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    source: text("source").notNull().default("Manual"),
    isSensitive: boolean("is_sensitive").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("memories_owner_idx").on(table.ownerId)]
);

export const activityLogs = pgTable(
  "activity_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    detail: text("detail").notNull().default(""),
    category: text("category").notNull().default("update"),
    engine: text("engine").notNull().default("Manual"),
    status: text("status").notNull().default("ok"),
    aiCallsUsed: integer("ai_calls_used").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("activity_logs_owner_idx").on(table.ownerId)]
);

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("Jarvis Session"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("conversations_owner_idx").on(table.ownerId)]
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    content: text("content").notNull(),
    provenance: text("provenance").notNull().default("suggestion"),
    toolCalls: jsonb("tool_calls").$type<string[] | null>().default(null),
    pendingAction: jsonb("pending_action")
      .$type<PendingActionData | null>()
      .default(null),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("messages_conversation_idx").on(table.conversationId),
    index("messages_owner_idx").on(table.ownerId),
  ]
);

export const aiUsage = pgTable(
  "ai_usage",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    route: text("route").notNull().default("assistant"),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    totalTokens: integer("total_tokens").notNull().default(0),
    requestCount: integer("request_count").notNull().default(1),
    status: text("status").notNull().default("ok"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("ai_usage_owner_idx").on(table.ownerId),
    index("ai_usage_created_idx").on(table.createdAt),
  ]
);

export const integrations = pgTable(
  "integrations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    accountLabel: text("account_label").notNull().default(""),
    scopes: text("scopes")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    selectedRepos: text("selected_repos")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    status: text("status").notNull().default("disconnected"),
    lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("integrations_owner_provider_idx").on(
      table.ownerId,
      table.provider
    ),
  ]
);

export const externalEvents = pgTable(
  "external_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    externalId: text("external_id").notNull(),
    eventType: text("event_type").notNull(),
    repoFullName: text("repo_full_name"),
    title: text("title").notNull(),
    summary: text("summary").notNull().default(""),
    url: text("url"),
    payload: jsonb("payload").$type<Record<string, unknown>>(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("external_events_dedup_idx").on(
      table.ownerId,
      table.provider,
      table.externalId
    ),
    index("external_events_owner_occurred_idx").on(
      table.ownerId,
      table.occurredAt
    ),
  ]
);

export const oauthTokens = pgTable(
  "oauth_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    accountEmail: text("account_email").notNull().default(""),
    encryptedAccessToken: text("encrypted_access_token").notNull(),
    encryptedRefreshToken: text("encrypted_refresh_token"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    grantedScopes: text("granted_scopes")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("oauth_tokens_owner_provider_idx").on(
      table.ownerId,
      table.provider
    ),
  ]
);

export const gmailMessages = pgTable(
  "gmail_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    messageId: text("message_id").notNull(),
    threadId: text("thread_id").notNull(),
    sender: text("sender").notNull().default(""),
    subject: text("subject").notNull().default(""),
    snippet: text("snippet").notNull().default(""),
    labels: text("labels")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    isUnread: boolean("is_unread").notNull().default(false),
    isImportant: boolean("is_important").notNull().default(false),
    isStarred: boolean("is_starred").notNull().default(false),
    webUrl: text("web_url").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("gmail_messages_owner_msg_idx").on(
      table.ownerId,
      table.messageId
    ),
    index("gmail_messages_owner_received_idx").on(
      table.ownerId,
      table.receivedAt
    ),
  ]
);

export const driveFiles = pgTable(
  "drive_files",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    fileId: text("file_id").notNull(),
    name: text("name").notNull(),
    mimeType: text("mime_type").notNull().default(""),
    webUrl: text("web_url").notNull(),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    modifiedAt: timestamp("modified_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("drive_files_owner_file_idx").on(table.ownerId, table.fileId),
    index("drive_files_owner_modified_idx").on(
      table.ownerId,
      table.modifiedAt
    ),
  ]
);

export const observerEvents = pgTable(
  "observer_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    source: text("source").notNull(),
    eventType: text("event_type").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id").notNull(),
    dedupKey: text("dedup_key").notNull(),
    title: text("title").notNull(),
    summary: text("summary").notNull().default(""),
    payload: jsonb("payload").$type<Record<string, unknown>>(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    observedAt: timestamp("observed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("observer_events_dedup_idx").on(table.ownerId, table.dedupKey),
    index("observer_events_owner_observed_idx").on(
      table.ownerId,
      table.observedAt
    ),
  ]
);

export const intelligenceRules = pgTable(
  "intelligence_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    ruleId: text("rule_id").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    source: text("source").notNull(),
    priority: text("priority").notNull().default("medium"),
    outputType: text("output_type").notNull().default("insight"),
    enabled: boolean("enabled").notNull().default(true),
    config: jsonb("config")
      .$type<{ threshold?: number; thresholdUnit?: string; cooldownMinutes?: number }>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    lastExecutedAt: timestamp("last_executed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("intelligence_rules_owner_rule_idx").on(
      table.ownerId,
      table.ruleId
    ),
  ]
);

export const intelligenceInsights = pgTable(
  "intelligence_insights",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    source: text("source").notNull(),
    ruleId: text("rule_id").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    priority: text("priority").notNull().default("medium"),
    status: text("status").notNull().default("new"),
    relatedResourceType: text("related_resource_type"),
    relatedResourceId: text("related_resource_id"),
    relatedUrl: text("related_url"),
    dedupKey: text("dedup_key").notNull(),
    snoozedUntil: timestamp("snoozed_until", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("intelligence_insights_dedup_idx").on(
      table.ownerId,
      table.dedupKey
    ),
    index("intelligence_insights_owner_status_idx").on(
      table.ownerId,
      table.status
    ),
  ]
);

export const ruleExecutionLogs = pgTable(
  "rule_execution_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    trigger: text("trigger").notNull().default("manual"),
    rulesEvaluated: integer("rules_evaluated").notNull().default(0),
    eventsObserved: integer("events_observed").notNull().default(0),
    insightsCreated: integer("insights_created").notNull().default(0),
    insightsUpdated: integer("insights_updated").notNull().default(0),
    insightsResolved: integer("insights_resolved").notNull().default(0),
    aiCallsUsed: integer("ai_calls_used").notNull().default(0),
    status: text("status").notNull().default("ok"),
    errorMessage: text("error_message"),
    durationMs: integer("duration_ms").notNull().default(0),
    executedAt: timestamp("executed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("rule_execution_logs_owner_executed_idx").on(
      table.ownerId,
      table.executedAt
    ),
  ]
);

export const backgroundJobs = pgTable(
  "background_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    jobId: text("job_id").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    intervalMinutes: integer("interval_minutes").notNull().default(30),
    enabled: boolean("enabled").notNull().default(true),
    timeoutMs: integer("timeout_ms").notNull().default(15000),
    maxRetries: integer("max_retries").notNull().default(3),
    status: text("status").notNull().default("idle"),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
    nextRunAt: timestamp("next_run_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    consecutiveFailures: integer("consecutive_failures").notNull().default(0),
    lastErrorCode: text("last_error_code"),
    lastSummary: text("last_summary"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("background_jobs_owner_job_idx").on(
      table.ownerId,
      table.jobId
    ),
    index("background_jobs_due_idx").on(
      table.ownerId,
      table.enabled,
      table.nextRunAt
    ),
  ]
);

export const jobExecutions = pgTable(
  "job_executions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    jobId: text("job_id").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    trigger: text("trigger").notNull().default("scheduler"),
    status: text("status").notNull().default("running"),
    attemptCount: integer("attempt_count").notNull().default(1),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    durationMs: integer("duration_ms").notNull().default(0),
    errorCode: text("error_code"),
    sanitizedSummary: text("sanitized_summary").notNull().default(""),
    nextRetryAt: timestamp("next_retry_at", { withTimezone: true }),
    aiCallsUsed: integer("ai_calls_used").notNull().default(0),
  },
  (table) => [
    uniqueIndex("job_executions_idempotency_idx").on(
      table.ownerId,
      table.idempotencyKey
    ),
    index("job_executions_owner_started_idx").on(
      table.ownerId,
      table.startedAt
    ),
  ]
);

export const jobLocks = pgTable(
  "job_locks",
  {
    lockKey: text("lock_key").primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    holderId: text("holder_id").notNull(),
    acquiredAt: timestamp("acquired_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("job_locks_expires_idx").on(table.expiresAt)]
);

export const briefingSchedules = pgTable(
  "briefing_schedules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    briefingType: text("briefing_type").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    aiEnabled: boolean("ai_enabled").notNull().default(false),
    localTime: text("local_time").notNull().default("07:00"),
    dayOfWeek: integer("day_of_week"),
    dailyAiBudget: integer("daily_ai_budget").notNull().default(2),
    lastGeneratedAt: timestamp("last_generated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("briefing_schedules_owner_type_idx").on(
      table.ownerId,
      table.briefingType
    ),
  ]
);

export const briefings = pgTable(
  "briefings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    briefingType: text("briefing_type").notNull(),
    reportingPeriod: text("reporting_period").notNull(),
    scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull(),
    generatedAt: timestamp("generated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    headline: text("headline").notNull(),
    deterministicSummary: text("deterministic_summary").notNull(),
    aiSummary: text("ai_summary"),
    mode: text("mode").notNull().default("deterministic"),
    sourceData: jsonb("source_data")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    sourceReferences: jsonb("source_references")
      .$type<{ source: string; label: string; syncedAt: string | null }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    dataFreshness: jsonb("data_freshness")
      .$type<{ provider: string; status: string; lastSyncAt: string | null; stale: boolean }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    status: text("status").notNull().default("completed"),
    aiUsageMeta: jsonb("ai_usage_meta")
      .$type<{ provider: string | null; model: string | null; tokens: number; aiCallsUsed: number }>()
      .notNull()
      .default(sql`'{"provider":null,"model":null,"tokens":0,"aiCallsUsed":0}'::jsonb`),
    contextHash: text("context_hash").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("briefings_owner_idempotency_idx").on(
      table.ownerId,
      table.idempotencyKey
    ),
    index("briefings_owner_generated_idx").on(
      table.ownerId,
      table.generatedAt
    ),
  ]
);

export const goals = pgTable(
  "goals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    targetDate: timestamp("target_date", { withTimezone: true }),
    status: text("status").notNull().default("active"),
    progressPercent: integer("progress_percent").notNull().default(0),
    lastEvaluatedAt: timestamp("last_evaluated_at", { withTimezone: true }),
    reviewNotes: jsonb("review_notes")
      .$type<{ evaluatedAt: string; progressPercent: number; summary: string }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("goals_owner_status_idx").on(table.ownerId, table.status)]
);

export const goalRelationships = pgTable(
  "goal_relationships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    targetType: text("target_type").notNull(), // "project" | "task"
    targetId: uuid("target_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("goal_relationships_unique_idx").on(
      table.ownerId,
      table.goalId,
      table.targetType,
      table.targetId
    ),
    index("goal_relationships_goal_idx").on(table.goalId),
  ]
);

export const detectedPatterns = pgTable(
  "detected_patterns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    patternType: text("pattern_type").notNull(),
    category: text("category").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    evidence: jsonb("evidence")
      .$type<{
        facts: string[];
        indicators: string[];
        sampleSize: number;
        minRequired: number;
      }>()
      .notNull(),
    confidence: text("confidence").notNull().default("medium"), // low | medium | high
    sampleSize: integer("sample_size").notNull().default(0),
    insufficientData: boolean("insufficient_data").notNull().default(false),
    deduplicationKey: text("deduplication_key").notNull(),
    lastDetectedAt: timestamp("last_detected_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("detected_patterns_owner_dedupe_idx").on(
      table.ownerId,
      table.deduplicationKey
    ),
  ]
);

export const recommendations = pgTable(
  "recommendations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    supportingEvidence: jsonb("supporting_evidence")
      .$type<{ facts: string[]; indicators: string[]; connections: string[] }>()
      .notNull(),
    sourceReferences: jsonb("source_references")
      .$type<{ source: string; label: string; syncedAt: string | null }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    dataFreshness: jsonb("data_freshness")
      .$type<
        { provider: string; status: string; lastSyncAt: string | null; stale: boolean }[]
      >()
      .notNull()
      .default(sql`'[]'::jsonb`),
    priority: text("priority").notNull().default("medium"), // critical | high | medium | low
    rankScore: integer("rank_score").notNull().default(50),
    suggestedAction: jsonb("suggested_action")
      .$type<{
        actionType: string;
        label: string;
        previewSummary: string;
        params: Record<string, unknown>;
      } | null>()
      .default(null),
    generationMethod: text("generation_method").notNull().default("deterministic"), // deterministic | ai_assisted
    status: text("status").notNull().default("active"), // active | accepted | dismissed | snoozed | resolved | expired
    snoozedUntil: timestamp("snoozed_until", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    resolutionCondition: text("resolution_condition").notNull().default(""),
    deduplicationKey: text("deduplication_key").notNull(),
    contextHash: text("context_hash").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("recommendations_owner_dedupe_idx").on(
      table.ownerId,
      table.deduplicationKey
    ),
    index("recommendations_owner_status_rank_idx").on(
      table.ownerId,
      table.status,
      table.rankScore
    ),
  ]
);

export const recommendationFeedback = pgTable(
  "recommendation_feedback",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    recommendationId: uuid("recommendation_id")
      .notNull()
      .references(() => recommendations.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    feedbackType: text("feedback_type").notNull(), // useful | not_useful | accepted | dismissed | snoozed
    reason: text("reason").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("recommendation_feedback_owner_cat_idx").on(
      table.ownerId,
      table.category
    ),
  ]
);

export const recommendationPreferences = pgTable(
  "recommendation_preferences",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    disabledCategories: text("disabled_categories")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    proactiveAiEnabled: boolean("proactive_ai_enabled").notNull().default(true),
    proactiveAiDailyBudget: integer("proactive_ai_daily_budget")
      .notNull()
      .default(1),
    minPatternSampleSize: integer("min_pattern_sample_size")
      .notNull()
      .default(3),
    inactivityThresholdDays: integer("inactivity_threshold_days")
      .notNull()
      .default(7),
    maxHomeRecommendations: integer("max_home_recommendations")
      .notNull()
      .default(5),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("recommendation_preferences_owner_idx").on(table.ownerId),
  ]
);

export const actionProposals = pgTable(
  "action_proposals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    recommendationId: uuid("recommendation_id").references(
      () => recommendations.id,
      { onDelete: "set null" }
    ),
    actionType: text("action_type").notNull(), // review_project | create_task | update_task_priority | organize_memory | review_calendar_window | open_external_resource
    title: text("title").notNull(),
    previewSummary: text("preview_summary").notNull(),
    params: jsonb("params").$type<Record<string, unknown>>().notNull(),
    paramsHash: text("params_hash").notNull(),
    status: text("status").notNull().default("pending"), // pending | confirmed | dismissed | executed | failed
    idempotencyKey: text("idempotency_key").notNull(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    executedAt: timestamp("executed_at", { withTimezone: true }),
    executionResult: text("execution_result"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("action_proposals_owner_idempotency_idx").on(
      table.ownerId,
      table.idempotencyKey
    ),
    index("action_proposals_owner_status_idx").on(table.ownerId, table.status),
  ]
);

export type ProfileRow = typeof profiles.$inferSelect;
export type ProjectRow = typeof projects.$inferSelect;
export type TaskRow = typeof tasks.$inferSelect;
export type MemoryRow = typeof memories.$inferSelect;
export type ActivityLogRow = typeof activityLogs.$inferSelect;
export type ConversationRow = typeof conversations.$inferSelect;
export type MessageRow = typeof messages.$inferSelect;
export type AiUsageRow = typeof aiUsage.$inferSelect;
export type IntegrationRow = typeof integrations.$inferSelect;
export type ExternalEventRow = typeof externalEvents.$inferSelect;
export type OAuthTokenRow = typeof oauthTokens.$inferSelect;
export type GmailMessageRow = typeof gmailMessages.$inferSelect;
export type DriveFileRow = typeof driveFiles.$inferSelect;
export type ObserverEventRow = typeof observerEvents.$inferSelect;
export type IntelligenceRuleRow = typeof intelligenceRules.$inferSelect;
export type IntelligenceInsightRow = typeof intelligenceInsights.$inferSelect;
export type RuleExecutionLogRow = typeof ruleExecutionLogs.$inferSelect;
export type BackgroundJobRow = typeof backgroundJobs.$inferSelect;
export type JobExecutionRow = typeof jobExecutions.$inferSelect;
export type JobLockRow = typeof jobLocks.$inferSelect;
export type BriefingScheduleRow = typeof briefingSchedules.$inferSelect;
export type BriefingRow = typeof briefings.$inferSelect;
export type GoalRow = typeof goals.$inferSelect;
export type GoalRelationshipRow = typeof goalRelationships.$inferSelect;
export type DetectedPatternRow = typeof detectedPatterns.$inferSelect;
export type RecommendationRow = typeof recommendations.$inferSelect;
export type RecommendationFeedbackRow = typeof recommendationFeedback.$inferSelect;
export type RecommendationPreferenceRow = typeof recommendationPreferences.$inferSelect;
export type ActionProposalRow = typeof actionProposals.$inferSelect;

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    title: text("title").notNull(),
    message: text("message").notNull(),
    priority: text("priority").notNull().default("medium"), // critical | high | medium | low
    sourceType: text("source_type").notNull(), // task | calendar | briefing | recommendation | integration | ai_usage | system
    sourceId: text("source_id"),
    relatedUrl: text("related_url").notNull().default("/"),
    deliveryStatus: text("delivery_status").notNull().default("pending"), // pending | queued | sent | suppressed | expired | dismissed
    readAt: timestamp("read_at", { withTimezone: true }),
    dismissedAt: timestamp("dismissed_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    deduplicationKey: text("deduplication_key").notNull(),
    groupKey: text("group_key"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("notifications_owner_dedupe_idx").on(
      table.ownerId,
      table.deduplicationKey
    ),
    index("notifications_owner_status_created_idx").on(
      table.ownerId,
      table.deliveryStatus,
      table.createdAt
    ),
  ]
);

export const notificationPreferences = pgTable(
  "notification_preferences",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    inAppEnabled: boolean("in_app_enabled").notNull().default(true),
    webPushEnabled: boolean("web_push_enabled").notNull().default(true),
    timezone: text("timezone").notNull().default("Asia/Jakarta"),
    quietHoursStart: text("quiet_hours_start").notNull().default("23:00"),
    quietHoursEnd: text("quiet_hours_end").notNull().default("07:00"),
    minPushPriority: text("min_push_priority").notNull().default("high"), // critical | high | medium | low
    maxNonUrgentPushPerDay: integer("max_non_urgent_push_per_day")
      .notNull()
      .default(5),
    disabledCategories: text("disabled_categories")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    dailyBriefingEnabled: boolean("daily_briefing_enabled")
      .notNull()
      .default(true),
    deadlineRemindersEnabled: boolean("deadline_reminders_enabled")
      .notNull()
      .default(true),
    calendarRemindersEnabled: boolean("calendar_reminders_enabled")
      .notNull()
      .default(true),
    recommendationNotificationsEnabled: boolean(
      "recommendation_notifications_enabled"
    )
      .notNull()
      .default(true),
    systemAlertsEnabled: boolean("system_alerts_enabled")
      .notNull()
      .default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("notification_preferences_owner_idx").on(table.ownerId),
  ]
);

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    deviceLabel: text("device_label").notNull().default("Browser Device"),
    userAgent: text("user_agent").notNull().default(""),
    status: text("status").notNull().default("active"), // active | expired | revoked
    failureCount: integer("failure_count").notNull().default(0),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("push_subscriptions_owner_endpoint_idx").on(
      table.ownerId,
      table.endpoint
    ),
    index("push_subscriptions_owner_status_idx").on(
      table.ownerId,
      table.status
    ),
  ]
);

export const notificationDeliveries = pgTable(
  "notification_deliveries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    notificationId: uuid("notification_id")
      .notNull()
      .references(() => notifications.id, { onDelete: "cascade" }),
    subscriptionId: uuid("subscription_id").references(
      () => pushSubscriptions.id,
      { onDelete: "set null" }
    ),
    channel: text("channel").notNull(), // in_app | web_push
    status: text("status").notNull().default("queued"), // queued | accepted_by_provider | failed | suppressed_quiet_hours | suppressed_limit | expired
    attemptCount: integer("attempt_count").notNull().default(0),
    nextRetryAt: timestamp("next_retry_at", { withTimezone: true }),
    errorCode: text("error_code"),
    sanitizedError: text("sanitized_error"),
    idempotencyKey: text("idempotency_key").notNull(),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("notification_deliveries_owner_idempotency_idx").on(
      table.ownerId,
      table.idempotencyKey
    ),
    index("notification_deliveries_status_retry_idx").on(
      table.ownerId,
      table.status,
      table.nextRetryAt
    ),
  ]
);

export type NotificationRow = typeof notifications.$inferSelect;
export type NotificationPreferenceRow =
  typeof notificationPreferences.$inferSelect;
export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;
export type NotificationDeliveryRow = typeof notificationDeliveries.$inferSelect;

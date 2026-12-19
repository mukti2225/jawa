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

export interface VoiceSettingsData {
  enabled: boolean;
  language: string;
  preferredVoiceUri: string | null;
  rate: number;
  pitch: number;
  volume: number;
  autoSpeak: boolean;
  showTranscript: boolean;
  saveTranscriptHistory: boolean;
}

export const DEFAULT_VOICE_SETTINGS_DATA: VoiceSettingsData = {
  enabled: true,
  language: "id-ID",
  preferredVoiceUri: null,
  rate: 1.0,
  pitch: 1.0,
  volume: 1.0,
  autoSpeak: true,
  showTranscript: true,
  saveTranscriptHistory: false,
};

export interface MessageContentPartData {
  id: string;
  type:
    | "text"
    | "voice_transcript"
    | "image_ref"
    | "document_ref"
    | "extracted_text_ref"
    | "knowledge_ref"
    | "tool_result_ref"
    | "agent_result_ref"
    | "deliverable_ref";
  label: string;
  sourceRef?: string;
  status: "ready" | "processed" | "failed" | "expired";
  accessScope: "owner" | "agents_allowed" | "restricted";
  sensitivity: "normal" | "sensitive";
  retentionPolicy: "permanent" | "extracted_only" | "metadata_only" | "ephemeral";
  createdAt: string;
}

export interface MessageSourceCitationData {
  sourceType: "document" | "spreadsheet" | "image" | "knowledge" | "project" | "agent";
  label: string;
  locator?: string;
  available: boolean;
}

export interface PendingActionData {
  id: string;
  toolName:
    | "proposeCreateTask"
    | "proposeCompleteTask"
    | "proposeCreateMemory"
    | "proposeCalendarEvent"
    | "proposeUpdateCalendarEvent"
    | "proposeDeleteCalendarEvent"
    | "proposeCreateReminder";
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
  aiDailyLimit: integer("ai_daily_limit").notNull().default(400),
  aiRequestsPerMinute: integer("ai_requests_per_minute").notNull().default(12),
  aiTokensPerMinute: integer("ai_tokens_per_minute").notNull().default(200000),
  aiMaxConcurrentRequests: integer("ai_max_concurrent_requests").notNull().default(2),
  voiceSettings: jsonb("voice_settings")
    .$type<VoiceSettingsData>()
    .notNull()
    .default(sql`'{"enabled":true,"language":"id-ID","preferredVoiceUri":null,"rate":1,"pitch":1,"volume":1,"autoSpeak":true,"showTranscript":true,"saveTranscriptHistory":false}'::jsonb`),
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
    description: text("description"),
    scheduledDate: text("scheduled_date"),
    scheduledStartAt: timestamp("scheduled_start_at", { withTimezone: true }),
    scheduledEndAt: timestamp("scheduled_end_at", { withTimezone: true }),
    completed: boolean("completed").notNull().default(false),
    status: text("status").notNull().default("todo"),
    isPriority: boolean("is_priority").notNull().default(false),
    dueAt: timestamp("due_at", { withTimezone: true }),
    reminderAt: timestamp("reminder_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    googleCalendarEventId: text("google_calendar_event_id"),
    googleCalendarHtmlLink: text("google_calendar_html_link"),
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
    index("tasks_owner_scheduled_idx").on(table.ownerId, table.scheduledDate),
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
    memoryType: text("memory_type").notNull().default("semantic"),
    provenance: text("provenance").notNull().default("Input manual pemilik"),
    verificationStatus: text("verification_status").notNull().default("confirmed"),
    accessScope: text("access_scope").notNull().default("agents_allowed"),
    aiProcessingAllowed: boolean("ai_processing_allowed").notNull().default(true),
    retentionPolicy: text("retention_policy").notNull().default("permanent"),
    validFrom: timestamp("valid_from", { withTimezone: true })
      .notNull()
      .defaultNow(),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    supersededBy: uuid("superseded_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("memories_owner_idx").on(table.ownerId),
    index("memories_owner_type_idx").on(table.ownerId, table.memoryType),
    index("memories_owner_status_idx").on(table.ownerId, table.verificationStatus),
  ]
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
    contentParts: jsonb("content_parts")
      .$type<MessageContentPartData[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    sourceCitations: jsonb("source_citations")
      .$type<MessageSourceCitationData[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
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
    agentId: text("agent_id"),
    executionMode: text("execution_mode").notNull().default("manual"), // manual | scheduled | collaboration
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
    contextReason: text("context_reason").notNull().default(""),
    priority: text("priority").notNull().default("medium"), // high | medium | low
    successCriteria: text("success_criteria")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    selectedAgentId: text("selected_agent_id").notNull().default("jawir_general"),
    executionPolicyMode: text("execution_policy_mode").notNull().default("manual"), // manual | semi_automatic | scheduled_proactive
    planApproved: boolean("plan_approved").notNull().default(false),
    planVersion: integer("plan_version").notNull().default(1),
    configVersion: text("config_version").notNull().default("1.0.0"),
    targetDate: timestamp("target_date", { withTimezone: true }),
    status: text("status").notNull().default("active"), // draft | active | paused | blocked | awaiting_approval | completed | cancelled | archived
    progressPercent: integer("progress_percent").notNull().default(0),
    completedAt: timestamp("completed_at", { withTimezone: true }),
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

export const agentDefinitions = pgTable(
  "agent_definitions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    agentId: text("agent_id").notNull(), // e.g. "jawir_general"
    name: text("name").notNull(),
    description: text("description").notNull(),
    version: text("version").notNull().default("1.0.0"),
    enabled: boolean("enabled").notNull().default(false), // Disabled by default until owner activation
    dailyRunLimit: integer("daily_run_limit").notNull().default(3),
    perRunAiLimit: integer("per_run_ai_limit").notNull().default(4),
    maxSteps: integer("max_steps").notNull().default(5),
    maxRetries: integer("max_retries").notNull().default(1),
    maxReplans: integer("max_replans").notNull().default(1),
    allowedCapabilities: text("allowed_capabilities")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    allowedTools: text("allowed_tools")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    contextPermissions: text("context_permissions")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    supportedObjectives: text("supported_objectives")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    riskPolicy: text("risk_policy").notNull().default("read_and_confirm_mutations"),
    approvalPolicy: text("approval_policy").notNull().default("confirm_mutations"),
    emergencyPaused: boolean("emergency_paused").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("agent_definitions_owner_agent_idx").on(
      table.ownerId,
      table.agentId
    ),
  ]
);

export const agentRuns = pgTable(
  "agent_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    agentId: text("agent_id").notNull(),
    agentVersion: text("agent_version").notNull().default("1.0.0"),
    objective: text("objective").notNull(),
    selectionMode: text("selection_mode").notNull().default("auto"),
    selectionReason: text("selection_reason"),
    intentType: text("intent_type").notNull(), // simple_question | deterministic_workflow | multi_step_objective | unsupported_request | needs_clarification | requires_approval
    status: text("status").notNull().default("queued"), // queued | planning | running | awaiting_approval | paused | completed | partially_completed | failed | cancelled | budget_exhausted
    aiCallsUsed: integer("ai_calls_used").notNull().default(0),
    stepsExecuted: integer("steps_executed").notNull().default(0),
    replanCount: integer("replan_count").notNull().default(0),
    currentStepIndex: integer("current_step_index").notNull().default(0),
    outcomeSummary: text("outcome_summary"),
    failureReason: text("failure_reason"),
    evaluationResult: jsonb("evaluation_result")
      .$type<{
        satisfied: boolean;
        completedSteps: number;
        totalSteps: number;
        unresolvedWork: string[];
        evidenceRefs: string[];
      } | null>()
      .default(null),
    idempotencyKey: text("idempotency_key").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("agent_runs_owner_idempotency_idx").on(
      table.ownerId,
      table.idempotencyKey
    ),
    index("agent_runs_owner_status_created_idx").on(
      table.ownerId,
      table.status,
      table.createdAt
    ),
  ]
);

export const agentPlans = pgTable(
  "agent_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    runId: uuid("run_id")
      .notNull()
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    successCriteria: text("success_criteria").array().notNull(),
    requiredContext: text("required_context").array().notNull(),
    steps: jsonb("steps")
      .$type<
        {
          index: number;
          title: string;
          toolId: string;
          dependsOn: number[];
          requiresApproval: boolean;
          expectedOutput: string;
          params: Record<string, unknown>;
        }[]
      >()
      .notNull(),
    stopConditions: text("stop_conditions").array().notNull(),
    planHash: text("plan_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("agent_plans_run_idx").on(table.runId)]
);

export const agentSteps = pgTable(
  "agent_steps",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    runId: uuid("run_id")
      .notNull()
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    stepIndex: integer("step_index").notNull(),
    title: text("title").notNull(),
    toolId: text("tool_id").notNull(),
    status: text("status").notNull().default("pending"), // pending | running | awaiting_approval | completed | failed | skipped | cancelled
    summary: text("summary").notNull().default(""),
    sanitizedResultRef: jsonb("sanitized_result_ref")
      .$type<Record<string, unknown> | null>()
      .default(null),
    attemptCount: integer("attempt_count").notNull().default(0),
    durationMs: integer("duration_ms").notNull().default(0),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("agent_steps_run_index_idx").on(table.runId, table.stepIndex),
  ]
);

export const agentApprovals = pgTable(
  "agent_approvals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    runId: uuid("run_id")
      .notNull()
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    stepIndex: integer("step_index").notNull(),
    actionType: text("action_type").notNull(),
    targetResource: text("target_resource").notNull(),
    previewSummary: text("preview_summary").notNull(),
    reason: text("reason").notNull(),
    expectedSideEffects: text("expected_side_effects").notNull(),
    params: jsonb("params").$type<Record<string, unknown>>().notNull(),
    paramsHash: text("params_hash").notNull(),
    planHash: text("plan_hash").notNull(),
    status: text("status").notNull().default("pending"), // pending | approved | rejected | cancelled | executed | expired
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    executionResult: text("execution_result"),
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("agent_approvals_owner_idempotency_idx").on(
      table.ownerId,
      table.idempotencyKey
    ),
    index("agent_approvals_run_status_idx").on(table.runId, table.status),
  ]
);

export const agentExecutionEvents = pgTable(
  "agent_execution_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    runId: uuid("run_id")
      .notNull()
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    eventType: text("event_type").notNull(),
    summary: text("summary").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("agent_execution_events_run_idx").on(table.runId)]
);

export type AgentDefinitionRow = typeof agentDefinitions.$inferSelect;
export type AgentRunRow = typeof agentRuns.$inferSelect;
export type AgentPlanRow = typeof agentPlans.$inferSelect;
export type AgentStepRow = typeof agentSteps.$inferSelect;
export type AgentApprovalRow = typeof agentApprovals.$inferSelect;
export type AgentExecutionEventRow = typeof agentExecutionEvents.$inferSelect;

// --- Phase 08C: Goal-Oriented Agent Execution ---

export const goalMilestones = pgTable(
  "goal_milestones",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    orderIndex: integer("order_index").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    successIndicator: text("success_indicator").notNull().default(""),
    dependsOnIndices: integer("depends_on_indices")
      .array()
      .notNull()
      .default(sql`'{}'::int[]`),
    targetDate: timestamp("target_date", { withTimezone: true }),
    priority: text("priority").notNull().default("medium"),
    weight: integer("weight").notNull().default(1),
    completionEvidence: text("completion_evidence"),
    status: text("status").notNull().default("pending"), // pending | in_progress | awaiting_approval | completed | blocked | cancelled
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("goal_milestones_goal_order_idx").on(table.goalId, table.orderIndex),
  ]
);

export const goalWorkItems = pgTable(
  "goal_work_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    milestoneId: uuid("milestone_id")
      .notNull()
      .references(() => goalMilestones.id, { onDelete: "cascade" }),
    orderIndex: integer("order_index").notNull(),
    title: text("title").notNull(),
    objective: text("objective").notNull(),
    agentId: text("agent_id").notNull(),
    requiredCapabilities: text("required_capabilities")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    allowedTools: text("allowed_tools")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    requiredInputs: jsonb("required_inputs")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    expectedOutput: text("expected_output").notNull().default(""),
    deliverableType: text("deliverable_type").notNull().default("project_analysis"),
    dependsOnIndices: integer("depends_on_indices")
      .array()
      .notNull()
      .default(sql`'{}'::int[]`),
    requiresApproval: boolean("requires_approval").notNull().default(false),
    maxSteps: integer("max_steps").notNull().default(5),
    estimatedAiBudget: integer("estimated_ai_budget").notNull().default(1),
    stopConditions: text("stop_conditions")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    idempotencyKey: text("idempotency_key").notNull(),
    status: text("status").notNull().default("pending"), // pending | ready | running | awaiting_approval | paused | completed | failed | blocked | cancelled
    lastRunId: uuid("last_run_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("goal_work_items_owner_idempotency_idx").on(
      table.ownerId,
      table.idempotencyKey
    ),
    index("goal_work_items_goal_status_idx").on(table.goalId, table.status),
  ]
);

export const goalPlanVersions = pgTable(
  "goal_plan_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    changeSummary: text("change_summary").notNull(),
    planSnapshot: jsonb("plan_snapshot")
      .$type<Record<string, unknown>>()
      .notNull(),
    approvedByOwner: boolean("approved_by_owner").notNull().default(false),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("goal_plan_versions_goal_version_idx").on(
      table.goalId,
      table.version
    ),
  ]
);

export const goalExecutionPolicies = pgTable(
  "goal_execution_policies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    mode: text("mode").notNull().default("manual"), // manual | semi_automatic | scheduled_proactive
    scheduledEnabled: boolean("scheduled_enabled").notNull().default(false),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    allowedCapabilities: text("allowed_capabilities")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    frequencyMinutes: integer("frequency_minutes").notNull().default(1440),
    aiBudgetPerRun: integer("ai_budget_per_run").notNull().default(3),
    maxRunCount: integer("max_run_count").notNull().default(5),
    runsExecuted: integer("runs_executed").notNull().default(0),
    maxReplansPerRun: integer("max_replans_per_run").notNull().default(1),
    lastScheduledRunAt: timestamp("last_scheduled_run_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("goal_execution_policies_goal_idx").on(table.goalId),
  ]
);

export const goalExecutionCheckpoints = pgTable(
  "goal_execution_checkpoints",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    workItemId: uuid("work_item_id")
      .notNull()
      .references(() => goalWorkItems.id, { onDelete: "cascade" }),
    agentRunId: uuid("agent_run_id").references(() => agentRuns.id, {
      onDelete: "set null",
    }),
    lastCompletedStepIndex: integer("last_completed_step_index")
      .notNull()
      .default(-1),
    nextStepIndex: integer("next_step_index").notNull().default(0),
    collectedResults: jsonb("collected_results")
      .$type<Record<string, unknown>[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    status: text("status").notNull().default("paused"), // active | paused | awaiting_approval | budget_exhausted | completed | cancelled
    leaseOwner: text("lease_owner"),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("goal_checkpoints_work_item_idx").on(table.workItemId),
    index("goal_checkpoints_owner_status_idx").on(table.ownerId, table.status),
  ]
);

export const goalDeliverables = pgTable(
  "goal_deliverables",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    milestoneId: uuid("milestone_id").references(() => goalMilestones.id, {
      onDelete: "set null",
    }),
    workItemId: uuid("work_item_id").references(() => goalWorkItems.id, {
      onDelete: "set null",
    }),
    deliverableType: text("deliverable_type").notNull(),
    title: text("title").notNull(),
    content: text("content").notNull(),
    sourceReferences: jsonb("source_references")
      .$type<{ source: string; label: string; syncedAt?: string | null }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    generationMethod: text("generation_method").notNull().default("deterministic"), // deterministic | ai_assisted
    version: integer("version").notNull().default(1),
    reviewStatus: text("review_status").notNull().default("pending_review"), // pending_review | reviewed | accepted | needs_revision
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("goal_deliverables_goal_created_idx").on(table.goalId, table.createdAt),
  ]
);

export type GoalMilestoneRow = typeof goalMilestones.$inferSelect;
export type GoalWorkItemRow = typeof goalWorkItems.$inferSelect;
export type GoalPlanVersionRow = typeof goalPlanVersions.$inferSelect;
export type GoalExecutionPolicyRow = typeof goalExecutionPolicies.$inferSelect;
export type GoalExecutionCheckpointRow = typeof goalExecutionCheckpoints.$inferSelect;
export type GoalDeliverableRow = typeof goalDeliverables.$inferSelect;

// --- Phase 08D: Multi-Agent Collaboration ---

export const collaborationWorkflows = pgTable(
  "collaboration_workflows",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    goalId: uuid("goal_id").references(() => goals.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    objective: text("objective").notNull(),
    scenario: text("scenario").notNull(), // creative_collaboration | project_collaboration | research_collaboration | parallel_collaboration | custom_team
    executionMode: text("execution_mode").notNull().default("sequential"), // sequential | parallel_bounded
    status: text("status").notNull().default("awaiting_approval"), // draft | awaiting_approval | running | paused | completed | partially_completed | blocked | failed | cancelled
    planApproved: boolean("plan_approved").notNull().default(false),
    planVersion: integer("plan_version").notNull().default(1),
    successCriteria: text("success_criteria")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    maxAgents: integer("max_agents").notNull().default(3),
    maxParallelTasks: integer("max_parallel_tasks").notNull().default(2),
    maxAiBudget: integer("max_ai_budget").notNull().default(6),
    aiCallsUsed: integer("ai_calls_used").notNull().default(0),
    maxSteps: integer("max_steps").notNull().default(10),
    stepsExecuted: integer("steps_executed").notNull().default(0),
    refinementCount: integer("refinement_count").notNull().default(0),
    replanCount: integer("replan_count").notNull().default(0),
    aggregatedResult: text("aggregated_result"),
    evaluationSummary: text("evaluation_summary"),
    conflictsDetected: jsonb("conflicts_detected")
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    idempotencyKey: text("idempotency_key").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("collaboration_workflows_owner_idemp_idx").on(
      table.ownerId,
      table.idempotencyKey
    ),
    index("collaboration_workflows_owner_status_idx").on(
      table.ownerId,
      table.status
    ),
  ]
);

export const collaborationMembers = pgTable(
  "collaboration_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    workflowId: uuid("workflow_id")
      .notNull()
      .references(() => collaborationWorkflows.id, { onDelete: "cascade" }),
    agentId: text("agent_id").notNull(),
    agentName: text("agent_name").notNull(),
    roleSummary: text("role_summary").notNull(),
    allowedTools: text("allowed_tools")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    allowedDataSources: text("allowed_data_sources")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    orderIndex: integer("order_index").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("collaboration_members_wf_idx").on(table.workflowId, table.orderIndex),
  ]
);

export const collaborationTasks = pgTable(
  "collaboration_tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    workflowId: uuid("workflow_id")
      .notNull()
      .references(() => collaborationWorkflows.id, { onDelete: "cascade" }),
    orderIndex: integer("order_index").notNull(),
    assignedAgentId: text("assigned_agent_id").notNull(),
    title: text("title").notNull(),
    objective: text("objective").notNull(),
    dependsOnIndices: integer("depends_on_indices")
      .array()
      .notNull()
      .default(sql`'{}'::int[]`),
    parallelGroup: text("parallel_group"),
    allowedCapabilities: text("allowed_capabilities")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    allowedTools: text("allowed_tools")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    expectedOutput: text("expected_output").notNull(),
    aiBudget: integer("ai_budget").notNull().default(2),
    aiCallsUsed: integer("ai_calls_used").notNull().default(0),
    status: text("status").notNull().default("pending"), // pending | running | paused | completed | blocked | failed | cancelled
    attemptCount: integer("attempt_count").notNull().default(0),
    checkpointStepIndex: integer("checkpoint_step_index").notNull().default(-1),
    outputSummary: text("output_summary"),
    sanitizedOutput: jsonb("sanitized_output")
      .$type<Record<string, unknown> | null>()
      .default(null),
    sourceReferences: jsonb("source_references")
      .$type<{ source: string; label: string; syncedAt?: string | null }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    errorMessage: text("error_message"),
    idempotencyKey: text("idempotency_key").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("collaboration_tasks_owner_idemp_idx").on(
      table.ownerId,
      table.idempotencyKey
    ),
    index("collaboration_tasks_wf_status_idx").on(table.workflowId, table.status),
  ]
);

export const agentHandoffs = pgTable(
  "agent_handoffs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    workflowId: uuid("workflow_id")
      .notNull()
      .references(() => collaborationWorkflows.id, { onDelete: "cascade" }),
    fromTaskId: uuid("from_task_id").references(() => collaborationTasks.id, {
      onDelete: "set null",
    }),
    fromAgentId: text("from_agent_id").notNull(),
    toAgentId: text("to_agent_id").notNull(),
    relevantOutput: text("relevant_output").notNull(),
    verifiedFacts: text("verified_facts")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    assumptions: text("assumptions")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    remainingQuestions: text("remaining_questions")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    knownLimitations: text("known_limitations")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    expectedNextAction: text("expected_next_action").notNull(),
    sourceReferences: jsonb("source_references")
      .$type<{ source: string; label: string; syncedAt?: string | null }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("agent_handoffs_wf_idx").on(table.workflowId)]
);

export const collaborationArtifacts = pgTable(
  "collaboration_artifacts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    workflowId: uuid("workflow_id")
      .notNull()
      .references(() => collaborationWorkflows.id, { onDelete: "cascade" }),
    producingAgentId: text("producing_agent_id").notNull(),
    accessScope: text("access_scope").notNull().default("workflow_members"),
    title: text("title").notNull(),
    content: text("content").notNull(),
    sourceReferences: jsonb("source_references")
      .$type<{ source: string; label: string; syncedAt?: string | null }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    version: integer("version").notNull().default(1),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("collaboration_artifacts_wf_idx").on(table.workflowId)]
);

export type CollaborationWorkflowRow = typeof collaborationWorkflows.$inferSelect;
export type CollaborationMemberRow = typeof collaborationMembers.$inferSelect;
export type CollaborationTaskRow = typeof collaborationTasks.$inferSelect;
export type AgentHandoffRow = typeof agentHandoffs.$inferSelect;
export type CollaborationArtifactRow = typeof collaborationArtifacts.$inferSelect;

export const knowledgeEntities = pgTable(
  "knowledge_entities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(),
    canonicalName: text("canonical_name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    description: text("description").notNull().default(""),
    linkedResourceType: text("linked_resource_type"),
    linkedResourceId: text("linked_resource_id"),
    verificationStatus: text("verification_status").notNull().default("source_backed"),
    sensitivity: text("sensitivity").notNull().default("normal"),
    accessScope: text("access_scope").notNull().default("agents_allowed"),
    aiProcessingAllowed: boolean("ai_processing_allowed").notNull().default(true),
    mergedIntoId: uuid("merged_into_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("knowledge_entities_owner_type_idx").on(table.ownerId, table.entityType),
    index("knowledge_entities_owner_norm_idx").on(table.ownerId, table.normalizedName),
    uniqueIndex("knowledge_entities_owner_resource_uidx").on(
      table.ownerId,
      table.linkedResourceType,
      table.linkedResourceId
    ),
  ]
);

export const knowledgeAliases = pgTable(
  "knowledge_aliases",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    entityId: uuid("entity_id")
      .notNull()
      .references(() => knowledgeEntities.id, { onDelete: "cascade" }),
    alias: text("alias").notNull(),
    normalizedAlias: text("normalized_alias").notNull(),
    sourceType: text("source_type").notNull().default("manual"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("knowledge_aliases_entity_idx").on(table.entityId),
    uniqueIndex("knowledge_aliases_owner_entity_norm_uidx").on(
      table.ownerId,
      table.entityId,
      table.normalizedAlias
    ),
  ]
);

export const knowledgeRelationships = pgTable(
  "knowledge_relationships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    sourceEntityId: uuid("source_entity_id")
      .notNull()
      .references(() => knowledgeEntities.id, { onDelete: "cascade" }),
    targetEntityId: uuid("target_entity_id")
      .notNull()
      .references(() => knowledgeEntities.id, { onDelete: "cascade" }),
    relationshipType: text("relationship_type").notNull(),
    evidence: text("evidence").notNull().default(""),
    generationMethod: text("generation_method").notNull().default("deterministic"),
    verificationStatus: text("verification_status").notNull().default("source_backed"),
    accessScope: text("access_scope").notNull().default("agents_allowed"),
    aiProcessingAllowed: boolean("ai_processing_allowed").notNull().default(true),
    validFrom: timestamp("valid_from", { withTimezone: true })
      .notNull()
      .defaultNow(),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    supersededBy: uuid("superseded_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("knowledge_rel_owner_src_idx").on(table.ownerId, table.sourceEntityId),
    index("knowledge_rel_owner_tgt_idx").on(table.ownerId, table.targetEntityId),
    uniqueIndex("knowledge_rel_active_triple_uidx").on(
      table.ownerId,
      table.sourceEntityId,
      table.targetEntityId,
      table.relationshipType
    ),
  ]
);

export const knowledgeSources = pgTable(
  "knowledge_sources",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    entityId: uuid("entity_id").references(() => knowledgeEntities.id, {
      onDelete: "cascade",
    }),
    relationshipId: uuid("relationship_id").references(
      () => knowledgeRelationships.id,
      { onDelete: "cascade" }
    ),
    memoryId: uuid("memory_id").references(() => memories.id, {
      onDelete: "cascade",
    }),
    sourceType: text("source_type").notNull(),
    sourceId: text("source_id").notNull(),
    sourceTitle: text("source_title").notNull(),
    excerpt: text("excerpt").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("knowledge_sources_entity_idx").on(table.entityId),
    index("knowledge_sources_rel_idx").on(table.relationshipId),
    index("knowledge_sources_memory_idx").on(table.memoryId),
  ]
);

export const knowledgeSuggestions = pgTable(
  "knowledge_suggestions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    suggestionType: text("suggestion_type").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    payload: jsonb("payload")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    sourceAgentId: text("source_agent_id"),
    confidenceNote: text("confidence_note").notNull().default("Saran deterministik"),
    status: text("status").notNull().default("pending"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("knowledge_suggestions_owner_status_idx").on(
      table.ownerId,
      table.status
    ),
  ]
);

export const knowledgeEmbeddings = pgTable(
  "knowledge_embeddings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    memoryId: uuid("memory_id").references(() => memories.id, {
      onDelete: "cascade",
    }),
    entityId: uuid("entity_id").references(() => knowledgeEntities.id, {
      onDelete: "cascade",
    }),
    modelIdentifier: text("model_identifier").notNull(),
    dimensions: integer("dimensions").notNull(),
    contentHash: text("content_hash").notNull(),
    vectorData: jsonb("vector_data").$type<number[] | null>(),
    aiProcessingAllowed: boolean("ai_processing_allowed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("knowledge_embeddings_memory_idx").on(table.memoryId),
    index("knowledge_embeddings_entity_idx").on(table.entityId),
  ]
);

export type KnowledgeEntityRow = typeof knowledgeEntities.$inferSelect;
export type KnowledgeAliasRow = typeof knowledgeAliases.$inferSelect;
export type KnowledgeRelationshipRow = typeof knowledgeRelationships.$inferSelect;
export type KnowledgeSourceRow = typeof knowledgeSources.$inferSelect;
export type KnowledgeSuggestionRow = typeof knowledgeSuggestions.$inferSelect;
export type KnowledgeEmbeddingRow = typeof knowledgeEmbeddings.$inferSelect;

export interface VisualAttachmentMeta {
  fileName: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  contentHash: string;
  redacted: boolean;
}

export interface VisualStructuredResult {
  summary: string;
  observations: string[];
  findings: string[];
  priorities: string[];
  recommendations: string[];
  limitations: string[];
  nextActions: string[];
}

export const visualAnalyses = pgTable(
  "visual_analyses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id").references(() => conversations.id, {
      onDelete: "set null",
    }),
    agentRunId: uuid("agent_run_id").references(() => agentRuns.id, {
      onDelete: "set null",
    }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    analysisMode: text("analysis_mode").notNull(),
    agentId: text("agent_id").notNull().default("general_agent"),
    prompt: text("prompt").notNull(),
    attachmentsMeta: jsonb("attachments_meta")
      .$type<VisualAttachmentMeta[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    resultStructured: jsonb("result_structured")
      .$type<VisualStructuredResult>()
      .notNull(),
    sourceReferences: jsonb("source_references")
      .$type<{ source: string; label: string }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    tokensUsed: integer("tokens_used").notNull().default(0),
    retentionPolicy: text("retention_policy").notNull().default("metadata_only"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("visual_analyses_owner_created_idx").on(
      table.ownerId,
      table.createdAt
    ),
  ]
);

export type VisualAnalysisRow = typeof visualAnalyses.$inferSelect;

export interface DocumentSpreadsheetSummary {
  rowCount: number;
  columnCount: number;
  headers: string[];
  numericColumns: Array<{
    column: string;
    count: number;
    sum: number;
    avg: number;
    min: number;
    max: number;
  }>;
}

export const multimodalDocuments = pgTable(
  "multimodal_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    documentKind: text("document_kind").notNull().default("text"), // text | markdown | csv | tsv | json
    sizeBytes: integer("size_bytes").notNull(),
    contentHash: text("content_hash").notNull(),
    chunkCount: integer("chunk_count").notNull().default(0),
    spreadsheetSummary: jsonb("spreadsheet_summary")
      .$type<DocumentSpreadsheetSummary | null>()
      .default(null),
    status: text("status").notNull().default("processed"), // processed | failed | expired
    aiProcessingAllowed: boolean("ai_processing_allowed").notNull().default(true),
    retentionPolicy: text("retention_policy").notNull().default("extracted_only"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("multimodal_docs_owner_created_idx").on(table.ownerId, table.createdAt),
    uniqueIndex("multimodal_docs_owner_hash_uidx").on(
      table.ownerId,
      table.contentHash
    ),
  ]
);

export const documentChunks = pgTable(
  "document_chunks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    documentId: uuid("document_id")
      .notNull()
      .references(() => multimodalDocuments.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    sectionLabel: text("section_label").notNull(),
    content: text("content").notNull(),
    tokenEstimate: integer("token_estimate").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("document_chunks_doc_idx").on(table.documentId, table.chunkIndex),
  ]
);

export type MultimodalDocumentRow = typeof multimodalDocuments.$inferSelect;
export type DocumentChunkRow = typeof documentChunks.$inferSelect;

export const mcpServers = pgTable(
  "mcp_servers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    serverKey: text("server_key").notNull(),
    displayName: text("display_name").notNull(),
    endpointUrl: text("endpoint_url").notNull(),
    provider: text("provider").notNull().default("custom_remote"),
    transport: text("transport").notNull().default("streamable_http"),
    authType: text("auth_type").notNull().default("none"), // none | bearer_token | oauth2
    encryptedCredential: text("encrypted_credential"),
    connectionStatus: text("connection_status").notNull().default("disconnected"), // disconnected | connected | error | revoked
    protocolVersion: text("protocol_version"),
    discoveredCapabilities: jsonb("discovered_capabilities")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    costClassification: text("cost_classification").notNull().default("free_rp0"), // free_rp0 | potential_paid
    allowPaid: boolean("allow_paid").notNull().default(false),
    enabled: boolean("enabled").notNull().default(false),
    lastConnectedAt: timestamp("last_connected_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("mcp_servers_owner_key_uidx").on(table.ownerId, table.serverKey),
    index("mcp_servers_owner_enabled_idx").on(table.ownerId, table.enabled),
  ]
);

export const mcpTools = pgTable(
  "mcp_tools",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    serverId: uuid("server_id")
      .notNull()
      .references(() => mcpServers.id, { onDelete: "cascade" }),
    namespacedToolId: text("namespaced_tool_id").notNull(),
    toolName: text("tool_name").notNull(),
    description: text("description").notNull().default(""),
    inputSchemaJson: jsonb("input_schema_json")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    outputSchemaJson: jsonb("output_schema_json").$type<Record<string, unknown> | null>(),
    schemaFingerprint: text("schema_fingerprint").notNull(),
    riskClassification: text("risk_classification").notNull().default("unknown_risk"), // read_only | low_risk_mutation | medium_risk_mutation | high_risk_mutation | unknown_risk
    approved: boolean("approved").notNull().default(false),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    enabled: boolean("enabled").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("mcp_tools_server_name_uidx").on(table.serverId, table.toolName),
    index("mcp_tools_owner_enabled_idx").on(table.ownerId, table.enabled, table.approved),
  ]
);

export type McpServerRow = typeof mcpServers.$inferSelect;
export type McpToolRow = typeof mcpTools.$inferSelect;

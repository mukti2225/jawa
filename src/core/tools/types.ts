import type { ZodTypeAny } from "zod";

export const TOOL_CATEGORIES = [
  "personal_context",
  "memory",
  "knowledge_graph",
  "projects",
  "tasks",
  "goals",
  "calendar",
  "github",
  "documents",
  "visual_analysis",
  "research",
  "rss",
  "public_web_reader",
  "calculator",
  "date_and_time",
  "data_processing",
  "notifications",
  "system_health",
] as const;

export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

export const TOOL_EXECUTION_STATUSES = [
  "success",
  "partial_success",
  "unavailable",
  "permission_denied",
  "approval_required",
  "invalid_input",
  "timeout",
  "budget_exceeded",
  "failed",
  "cancelled",
] as const;

export type ToolExecutionStatus = (typeof TOOL_EXECUTION_STATUSES)[number];

export type ToolRiskClassification =
  | "read_only"
  | "internal_mutation"
  | "prohibited_external_write";

export type ToolDataSensitivity =
  | "public"
  | "internal"
  | "restricted_private";

export type ToolBudgetRequirement =
  | "none_deterministic"
  | "neon_db_read"
  | "neon_external_fetch"
  | "gemini_ai";

export interface UniversalToolMetadata {
  toolId: string;
  displayName: string;
  description: string;
  category: ToolCategory;
  version: string;
  inputSchema: ZodTypeAny;
  outputSchema: ZodTypeAny;
  requiredPermissions: string[];
  supportedAgents: string[];
  riskClassification: ToolRiskClassification;
  dataSensitivity: ToolDataSensitivity;
  externalDataRestrictions: string[];
  availability: "active" | "conditional" | "disabled";
  integrationDependencies: string[];
  timeoutMs: number;
  rateLimitPerRun: number;
  budgetRequirement: ToolBudgetRequirement;
  approvalRequirement: "none" | "owner_confirmation";
  errorHandlingPolicy: "fail_closed" | "return_partial" | "surface_unavailable";
}

export interface ToolSourceReference {
  id: string;
  label: string;
  url?: string | null;
  sourceType: string;
  retrievedAt: string;
}

export interface NormalizedToolResult<T = Record<string, unknown>> {
  executionId: string;
  toolId: string;
  status: ToolExecutionStatus;
  summary: string;
  data: T | null;
  sourceReferences: ToolSourceReference[];
  retrievedAt: string;
  dataFreshness: "realtime" | "synced" | "cached" | "deterministic";
  errorCategory: string | null;
  durationMs: number;
  budgetUsage: {
    aiCalls: number;
    externalFetches: number;
    dbReads: number;
  };
  limitations: string[];
}

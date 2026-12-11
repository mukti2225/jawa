import type { ZodTypeAny } from "zod";

export const ACTION_INTENT_KINDS = [
  "read",
  "analyze",
  "create",
  "update",
  "delete",
  "schedule",
  "execute_workflow",
] as const;

export type ActionIntentKind = (typeof ACTION_INTENT_KINDS)[number];

export const ACTION_RISK_LEVELS = [
  "read_only",
  "low_risk_mutation",
  "medium_risk_mutation",
  "high_risk_mutation",
] as const;

export type ActionRiskLevel = (typeof ACTION_RISK_LEVELS)[number];

export const ACTION_EXECUTION_STATES = [
  "proposed",
  "awaiting_approval",
  "approved",
  "executing",
  "verifying",
  "succeeded",
  "failed",
  "cancelled",
  "outcome_unknown",
] as const;

export type ActionExecutionState = (typeof ACTION_EXECUTION_STATES)[number];

export type ActionProviderId = "jawir_internal" | "google_calendar" | "mcp";

export interface RegisteredActionDefinition {
  actionId: string;
  provider: ActionProviderId;
  displayName: string;
  description: string;
  inputSchema: ZodTypeAny;
  outputSchema: ZodTypeAny;
  requiredPermissions: string[];
  requiredOAuthScopes: string[];
  supportedAgents: string[];
  riskClassification: ActionRiskLevel;
  approvalRequired: boolean;
  timeoutMs: number;
  retryPolicy: {
    maxRetries: number;
    allowBlindRetryOnUnknown: false;
  };
  idempotencyPolicy: "required_per_proposal" | "none_read_only";
  verificationStrategy: "read_back_verify" | "db_returning_verify" | "none";
  availability: "active" | "requires_oauth_scope";
  version: string;
}

export interface ActionPreviewPayload {
  actionId: string;
  provider: ActionProviderId;
  title: string;
  summary: string;
  targetResource: string;
  timeRangeLabelJakarta?: string | null;
  riskClassification: ActionRiskLevel;
  params: Record<string, unknown>;
  paramsHash: string;
  conflicts?: Array<{
    title: string;
    windowLabelJakarta: string;
  }>;
  warnings?: string[];
}

export interface ActionExecutionResult {
  actionId: string;
  provider: ActionProviderId;
  state: ActionExecutionState;
  summary: string;
  verified: boolean;
  resourceId?: string | null;
  resourceUrl?: string | null;
  etag?: string | null;
  data?: Record<string, unknown> | null;
  errorCategory?: string | null;
  reconciled?: boolean;
  durationMs: number;
}

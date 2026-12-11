import type {
  ActionExecutionResult,
  ActionPreviewPayload,
  ActionProviderId,
} from "./types.ts";

export interface ActionAdapterContext {
  ownerId: string;
  idempotencyKey: string;
  signal?: AbortSignal;
}

export interface ActionCapabilityStatus {
  provider: ActionProviderId;
  connected: boolean;
  readEnabled: boolean;
  writeEnabled: boolean;
  missingScopes: string[];
  accountLabel?: string | null;
}

/**
 * Reusable, provider-independent Action Adapter contract.
 * Future adapters (Gmail, Drive, Docs, Sheets, GitHub, Canva, Figma, Vercel, MCP)
 * implement this exact interface without modifying the core Universal Action Engine.
 */
export interface ActionAdapter {
  readonly provider: ActionProviderId;

  detectCapability(ownerId: string): Promise<ActionCapabilityStatus>;

  validatePermissions(
    ownerId: string,
    actionId: string
  ): Promise<{ ok: true } | { ok: false; reason: string; missingScope?: string }>;

  prepareAction(
    ctx: ActionAdapterContext,
    actionId: string,
    params: Record<string, unknown>
  ): Promise<ActionPreviewPayload>;

  execute(
    ctx: ActionAdapterContext,
    actionId: string,
    params: Record<string, unknown>
  ): Promise<ActionExecutionResult>;

  verify(
    ctx: ActionAdapterContext,
    actionId: string,
    result: ActionExecutionResult,
    params: Record<string, unknown>
  ): Promise<ActionExecutionResult>;

  reconcile(
    ctx: ActionAdapterContext,
    actionId: string,
    params: Record<string, unknown>
  ): Promise<ActionExecutionResult>;

  normalizeError(err: unknown): {
    category: string;
    message: string;
    state: "failed" | "outcome_unknown";
  };
}

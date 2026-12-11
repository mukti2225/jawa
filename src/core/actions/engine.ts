import { db } from "@/db";
import { activityLogs } from "@/db/schema";
import {
  UNIVERSAL_ACTION_REGISTRY,
  computeActionParamsHash,
} from "@/core/actions/registry";
import type { ActionAdapter } from "@/core/actions/adapter";
import { GoogleCalendarActionAdapter } from "@/core/actions/adapters/google-calendar";
import { JawirInternalActionAdapter } from "@/core/actions/adapters/jawir-internal";
import { McpActionAdapter } from "@/core/actions/adapters/mcp";
import type {
  ActionExecutionResult,
  ActionPreviewPayload,
  ActionProviderId,
} from "@/core/actions/types";

function getDefaultAdapters(): Map<ActionProviderId, ActionAdapter> {
  const map = new Map<ActionProviderId, ActionAdapter>();
  map.set("jawir_internal", new JawirInternalActionAdapter());
  map.set("google_calendar", new GoogleCalendarActionAdapter());
  map.set("mcp", new McpActionAdapter());
  return map;
}

/**
 * Provider-independent Universal Action Engine:
 * Understand -> Plan -> Validate -> Prepare -> Approve -> Execute -> Verify -> Report.
 */
export async function prepareUniversalActionProposal(input: {
  ownerId: string;
  actionId: string;
  params: Record<string, unknown>;
  idempotencyKey: string;
  adapters?: Map<ActionProviderId, ActionAdapter>;
}): Promise<
  | { ok: true; preview: ActionPreviewPayload }
  | { ok: false; error: string; missingScope?: string }
> {
  const def = UNIVERSAL_ACTION_REGISTRY[input.actionId];
  if (!def) {
    return { ok: false, error: `Aksi tidak terdaftar: ${input.actionId}` };
  }

  const adapters = input.adapters ?? getDefaultAdapters();
  const adapter = adapters.get(def.provider);
  if (!adapter) {
    return { ok: false, error: `Adapter penyedia ${def.provider} belum tersedia.` };
  }

  const perm = await adapter.validatePermissions(input.ownerId, input.actionId);
  if (!perm.ok) {
    return { ok: false, error: perm.reason, missingScope: perm.missingScope };
  }

  const parsed = def.inputSchema.safeParse(input.params);
  if (!parsed.success) {
    return {
      ok: false,
      error: `Parameter aksi tidak valid: ${parsed.error.issues[0]?.message ?? "schema mismatch"}`,
    };
  }

  const preview = await adapter.prepareAction(
    { ownerId: input.ownerId, idempotencyKey: input.idempotencyKey },
    input.actionId,
    parsed.data as Record<string, unknown>
  );

  return { ok: true, preview };
}

export async function executeApprovedUniversalAction(input: {
  ownerId: string;
  actionId: string;
  params: Record<string, unknown>;
  expectedParamsHash?: string;
  idempotencyKey: string;
  adapters?: Map<ActionProviderId, ActionAdapter>;
  skipAuditLog?: boolean;
}): Promise<ActionExecutionResult> {
  const startedAt = Date.now();
  const def = UNIVERSAL_ACTION_REGISTRY[input.actionId];
  if (!def) {
    return {
      actionId: input.actionId,
      provider: "jawir_internal",
      state: "failed",
      summary: `Aksi tidak terdaftar: ${input.actionId}`,
      verified: false,
      errorCategory: "unregistered_action",
      durationMs: Date.now() - startedAt,
    };
  }

  const adapters = input.adapters ?? getDefaultAdapters();
  const adapter = adapters.get(def.provider);
  if (!adapter) {
    return {
      actionId: input.actionId,
      provider: def.provider,
      state: "failed",
      summary: `Adapter penyedia ${def.provider} tidak tersedia.`,
      verified: false,
      errorCategory: "adapter_unavailable",
      durationMs: Date.now() - startedAt,
    };
  }

  // Re-validate parameter hash so old approvals cannot be reused for altered params
  const parsed = def.inputSchema.safeParse(input.params);
  if (!parsed.success) {
    return {
      actionId: input.actionId,
      provider: def.provider,
      state: "failed",
      summary: `Parameter tidak valid saat eksekusi: ${parsed.error.issues[0]?.message ?? "invalid"}`,
      verified: false,
      errorCategory: "invalid_input",
      durationMs: Date.now() - startedAt,
    };
  }

  const validatedParams = parsed.data as Record<string, unknown>;
  if (input.expectedParamsHash) {
    const actualHash = computeActionParamsHash(validatedParams);
    if (actualHash !== input.expectedParamsHash) {
      return {
        actionId: input.actionId,
        provider: def.provider,
        state: "failed",
        summary: "Parameter telah berubah sejak persetujuan dibuat; persetujuan baru diperlukan.",
        verified: false,
        errorCategory: "approval_hash_mismatch",
        durationMs: Date.now() - startedAt,
      };
    }
  }

  // Re-validate permissions right before execution
  const perm = await adapter.validatePermissions(input.ownerId, input.actionId);
  if (!perm.ok) {
    return {
      actionId: input.actionId,
      provider: def.provider,
      state: "failed",
      summary: perm.reason,
      verified: false,
      errorCategory: perm.missingScope ? "missing_scope" : "permission_denied",
      durationMs: Date.now() - startedAt,
    };
  }

  let result: ActionExecutionResult;
  const ctx = { ownerId: input.ownerId, idempotencyKey: input.idempotencyKey };

  try {
    result = await Promise.race([
      adapter.execute(ctx, input.actionId, validatedParams),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("ACTION_TIMEOUT")), def.timeoutMs)
      ),
    ]);

    if (result.state === "verifying" && def.verificationStrategy === "read_back_verify") {
      result = await adapter.verify(ctx, input.actionId, result, validatedParams);
    }
  } catch (err) {
    const norm = adapter.normalizeError(err);
    if (norm.state === "outcome_unknown") {
      // Never blind-retry unknown mutations; reconcile first
      result = await adapter.reconcile(ctx, input.actionId, validatedParams);
    } else {
      result = {
        actionId: input.actionId,
        provider: def.provider,
        state: "failed",
        summary: norm.message,
        verified: false,
        errorCategory: norm.category,
        durationMs: Date.now() - startedAt,
      };
    }
  }

  if (!input.skipAuditLog) {
    await db
      .insert(activityLogs)
      .values({
        ownerId: input.ownerId,
        title: `${def.displayName} (${result.state})`,
        detail: `${result.summary.slice(0, 180)} [${def.provider}]`,
        category: result.state === "succeeded" ? "update" : "alert",
        engine: "Universal Action Engine",
        status: result.state === "succeeded" ? "ok" : "error",
        aiCallsUsed: 0,
      })
      .catch(() => {});
  }

  return result;
}

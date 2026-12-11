import { randomUUID } from "node:crypto";
import { UNIVERSAL_TOOL_REGISTRY } from "./registry.ts";
import type { NormalizedToolResult, ToolExecutionStatus } from "./types.ts";

/**
 * Runs a registered tool through the standardized 10-stage bounded execution pipeline:
 * 1. Lookup & availability -> 2. Permission check -> 3. Input Zod validation ->
 * 4. Timeout/cancellation guard -> 5. Execution -> 6. Output normalization ->
 * 7. Error classification -> 8. Duration & budget accounting.
 */
export async function executeNormalizedTool<T extends Record<string, unknown>>(input: {
  toolId: string;
  agentId: string;
  allowedTools: string[];
  params: Record<string, unknown>;
  signal?: AbortSignal;
  runner: (validatedParams: Record<string, unknown>) => Promise<{
    summary: string;
    data: T;
    sourceReferences?: NormalizedToolResult["sourceReferences"];
    externalFetches?: number;
    dbReads?: number;
    limitations?: string[];
  }>;
}): Promise<NormalizedToolResult<T>> {
  const executionId = randomUUID();
  const startedAt = Date.now();
  const retrievedAt = new Date().toISOString();
  const meta = UNIVERSAL_TOOL_REGISTRY[input.toolId];

  const failResult = (
    status: ToolExecutionStatus,
    summary: string,
    errorCategory: string
  ): NormalizedToolResult<T> => ({
    executionId,
    toolId: input.toolId,
    status,
    summary,
    data: null,
    sourceReferences: [],
    retrievedAt,
    dataFreshness: "deterministic",
    errorCategory,
    durationMs: Date.now() - startedAt,
    budgetUsage: { aiCalls: 0, externalFetches: 0, dbReads: 0 },
    limitations: [summary],
  });

  if (!meta) {
    return failResult("unavailable", `Tool tidak terdaftar: ${input.toolId}`, "unregistered_tool");
  }

  if (meta.riskClassification === "prohibited_external_write") {
    return failResult("permission_denied", `Alat tulis eksternal dilarang: ${input.toolId}`, "prohibited_external_write");
  }

  if (!input.allowedTools.includes(input.toolId) || !meta.supportedAgents.includes(input.agentId)) {
    return failResult("permission_denied", `Agen ${input.agentId} tidak memiliki izin untuk tool ${input.toolId}.`, "permission_denied");
  }

  if (input.signal?.aborted) {
    return failResult("cancelled", "Eksekusi tool dibatalkan.", "cancelled");
  }

  const parsedInput = meta.inputSchema.safeParse(input.params);
  if (!parsedInput.success) {
    return failResult(
      "invalid_input",
      `Input tool ${input.toolId} tidak valid: ${parsedInput.error.issues[0]?.message ?? "schema mismatch"}`,
      "invalid_input"
    );
  }

  try {
    const out = await Promise.race([
      input.runner(parsedInput.data as Record<string, unknown>),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("TOOL_TIMEOUT")), meta.timeoutMs)
      ),
    ]);

    return {
      executionId,
      toolId: input.toolId,
      status: out.limitations && out.limitations.length > 0 ? "partial_success" : "success",
      summary: out.summary,
      data: out.data,
      sourceReferences: out.sourceReferences ?? [],
      retrievedAt,
      dataFreshness:
        meta.budgetRequirement === "none_deterministic"
          ? "deterministic"
          : meta.budgetRequirement === "neon_external_fetch"
            ? "realtime"
            : "synced",
      errorCategory: null,
      durationMs: Date.now() - startedAt,
      budgetUsage: {
        aiCalls: 0,
        externalFetches: out.externalFetches ?? 0,
        dbReads: out.dbReads ?? (meta.budgetRequirement === "neon_db_read" ? 1 : 0),
      },
      limitations: out.limitations ?? [],
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Tool execution failed.";
    if (msg === "TOOL_TIMEOUT") {
      return failResult("timeout", `Tool ${input.toolId} melebihi batas waktu (${meta.timeoutMs} ms).`, "timeout");
    }
    if (msg.toLowerCase().includes("budget") || msg.toLowerCase().includes("kuota") || msg.toLowerCase().includes("batas")) {
      return failResult("budget_exceeded", msg, "budget_exceeded");
    }
    return failResult("failed", msg, "execution_error");
  }
}

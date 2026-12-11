import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { mcpServers, mcpTools } from "@/db/schema";
import { computeActionParamsHash } from "@/core/actions/registry";
import type {
  ActionAdapter,
  ActionAdapterContext,
  ActionCapabilityStatus,
} from "@/core/actions/adapter";
import type {
  ActionExecutionResult,
  ActionPreviewPayload,
  ActionRiskLevel,
} from "@/core/actions/types";
import { executeAuthorizedMcpTool } from "@/core/mcp/executor";

/**
 * MCP Action Adapter integrating approved MCP mutations into the Universal Action Engine.
 * Enforces owner approval, schemaFingerprint binding, and never performs blind retries.
 */
export class McpActionAdapter implements ActionAdapter {
  readonly provider = "mcp" as const;

  async detectCapability(ownerId: string): Promise<ActionCapabilityStatus> {
    const servers = await db
      .select({ enabled: mcpServers.enabled, connectionStatus: mcpServers.connectionStatus })
      .from(mcpServers)
      .where(eq(mcpServers.ownerId, ownerId));
    const active = servers.some((s) => s.enabled && s.connectionStatus === "connected");
    return {
      provider: this.provider,
      connected: active,
      readEnabled: active,
      writeEnabled: active,
      missingScopes: [],
    };
  }

  async validatePermissions(
    ownerId: string,
    actionId: string
  ): Promise<{ ok: true } | { ok: false; reason: string }> {
    const [tool] = await db
      .select()
      .from(mcpTools)
      .where(
        and(eq(mcpTools.ownerId, ownerId), eq(mcpTools.namespacedToolId, actionId))
      )
      .limit(1);

    if (!tool || !tool.approved || !tool.enabled) {
      return {
        ok: false,
        reason: `Tool MCP ${actionId} belum diotorisasi atau sedang nonaktif.`,
      };
    }
    if (tool.riskClassification === "unknown_risk") {
      return {
        ok: false,
        reason: `Tool MCP ${actionId} berisiko tidak diketahui sehingga diblokir.`,
      };
    }
    return { ok: true };
  }

  async prepareAction(
    _ctx: ActionAdapterContext,
    actionId: string,
    params: Record<string, unknown>
  ): Promise<ActionPreviewPayload> {
    const riskLevel: ActionRiskLevel = "medium_risk_mutation";
    return {
      actionId,
      provider: this.provider,
      title: actionId,
      summary: `Jalankan tool MCP terhubung: ${actionId}`,
      targetResource: `MCP Server (${actionId})`,
      riskClassification: riskLevel,
      params,
      paramsHash: computeActionParamsHash(params),
      warnings: ["Pastikan parameter sudah sesuai sebelum menyetujui eksekusi MCP jarak jauh."],
    };
  }

  async execute(
    ctx: ActionAdapterContext,
    actionId: string,
    params: Record<string, unknown>
  ): Promise<ActionExecutionResult> {
    const res = await executeAuthorizedMcpTool({
      ownerId: ctx.ownerId,
      namespacedToolId: actionId,
      args: params,
    });
    return {
      actionId,
      provider: this.provider,
      state: res.ok ? "succeeded" : "failed",
      summary: res.summary,
      verified: res.ok,
      data: res.framedOutput ? { output: res.framedOutput } : null,
      errorCategory: res.errorCategory ?? null,
      durationMs: res.durationMs,
    };
  }

  async verify(
    _ctx: ActionAdapterContext,
    _actionId: string,
    result: ActionExecutionResult
  ): Promise<ActionExecutionResult> {
    return result;
  }

  async reconcile(
    _ctx: ActionAdapterContext,
    actionId: string
  ): Promise<ActionExecutionResult> {
    return {
      actionId,
      provider: this.provider,
      state: "outcome_unknown",
      summary: "Hasil eksekusi remote MCP tidak pasti; tidak dilakukan retry otomatis.",
      verified: false,
      reconciled: true,
      durationMs: 0,
    };
  }

  normalizeError(err: unknown): {
    category: string;
    message: string;
    state: "failed" | "outcome_unknown";
  } {
    const msg = err instanceof Error ? err.message : "Galat koneksi MCP.";
    return {
      category: msg.toLowerCase().includes("waktu") ? "timeout" : "mcp_error",
      message: msg.slice(0, 180),
      state: msg.toLowerCase().includes("waktu") ? "outcome_unknown" : "failed",
    };
  }
}

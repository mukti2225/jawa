import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, mcpServers, mcpTools } from "@/db/schema";
import { decryptSecret } from "@/core/integrations/crypto";
import { recordAiUsage } from "@/core/ai/usage";
import { JawirMcpClient } from "@/core/mcp/client";
import {
  frameUntrustedMcpContent,
  redactMcpSecrets,
} from "@/core/mcp/pure";
import type { McpTransport } from "@/core/mcp/types";

export async function executeAuthorizedMcpTool(input: {
  ownerId: string;
  namespacedToolId: string;
  args: Record<string, unknown>;
  expectedSchemaFingerprint?: string;
  transport?: McpTransport;
}): Promise<{
  ok: boolean;
  summary: string;
  framedOutput?: string;
  errorCategory?: string;
  durationMs: number;
}> {
  const startedAt = Date.now();
  const [tool] = await db
    .select()
    .from(mcpTools)
    .where(
      and(
        eq(mcpTools.ownerId, input.ownerId),
        eq(mcpTools.namespacedToolId, input.namespacedToolId)
      )
    )
    .limit(1);

  if (!tool) {
    return {
      ok: false,
      summary: `Tool MCP tidak ditemukan: ${input.namespacedToolId}`,
      errorCategory: "unregistered_tool",
      durationMs: Date.now() - startedAt,
    };
  }

  if (!tool.approved || !tool.enabled) {
    return {
      ok: false,
      summary: `Tool MCP ${input.namespacedToolId} belum disetujui atau sedang dinonaktifkan.`,
      errorCategory: "permission_denied",
      durationMs: Date.now() - startedAt,
    };
  }

  if (tool.riskClassification === "unknown_risk") {
    return {
      ok: false,
      summary: `Tool MCP ${input.namespacedToolId} berisiko tidak diketahui sehingga diblokir.`,
      errorCategory: "unknown_risk_blocked",
      durationMs: Date.now() - startedAt,
    };
  }

  if (
    input.expectedSchemaFingerprint &&
    input.expectedSchemaFingerprint !== tool.schemaFingerprint
  ) {
    return {
      ok: false,
      summary: "Skema tool MCP telah berubah sejak persetujuan dibuat; pemeriksaan ulang diperlukan.",
      errorCategory: "schema_fingerprint_mismatch",
      durationMs: Date.now() - startedAt,
    };
  }

  const [server] = await db
    .select()
    .from(mcpServers)
    .where(and(eq(mcpServers.id, tool.serverId), eq(mcpServers.ownerId, input.ownerId)))
    .limit(1);

  if (!server || !server.enabled || server.connectionStatus !== "connected") {
    return {
      ok: false,
      summary: "Server MCP terkait sedang nonaktif atau terputus.",
      errorCategory: "server_disconnected",
      durationMs: Date.now() - startedAt,
    };
  }

  if (server.costClassification === "potential_paid" && !server.allowPaid) {
    return {
      ok: false,
      summary: "Eksekusi MCP diblokir oleh kebijakan Free-First.",
      errorCategory: "budget_policy_blocked",
      durationMs: Date.now() - startedAt,
    };
  }

  const client = new JawirMcpClient(input.transport);
  const authHeader = server.encryptedCredential
    ? `Bearer ${decryptSecret(server.encryptedCredential)}`
    : undefined;

  try {
    const res = await client.callTool(server.endpointUrl, tool.toolName, input.args, {
      authHeader,
      protocolVersion: server.protocolVersion ?? undefined,
      timeoutMs: 10_000,
    });

    const rawText = (res.content ?? [])
      .map((c) => c.text ?? "")
      .filter(Boolean)
      .join("\n");

    const framedOutput = frameUntrustedMcpContent(server.serverKey, rawText);

    // Deterministic MCP accounting (model="mcp_remote", 0 Gemini tokens)
    await recordAiUsage({
      ownerId: input.ownerId,
      provider: `mcp:${server.serverKey}`,
      model: "mcp_remote",
      route: "mcp_execution",
      executionMode: "manual",
      requestCount: 1,
      status: res.isError ? "error" : "ok",
    });

    await db.insert(activityLogs).values({
      ownerId: input.ownerId,
      title: `MCP Tool: ${tool.namespacedToolId}`,
      detail: `Status: ${res.isError ? "error" : "ok"} · Durasi: ${Date.now() - startedAt} ms`,
      category: res.isError ? "alert" : "update",
      engine: "MCP Client",
      status: res.isError ? "error" : "ok",
      aiCallsUsed: 0,
    });

    return {
      ok: !res.isError,
      summary: res.isError
        ? `Tool MCP mengembalikan galat: ${redactMcpSecrets(rawText).slice(0, 140)}`
        : `Tool MCP ${tool.toolName} selesai dijalankan.`,
      framedOutput,
      errorCategory: res.isError ? "remote_tool_error" : undefined,
      durationMs: Date.now() - startedAt,
    };
  } catch (err) {
    const safeMsg = redactMcpSecrets(
      err instanceof Error ? err.message : "Eksekusi MCP gagal."
    ).slice(0, 180);

    await recordAiUsage({
      ownerId: input.ownerId,
      provider: `mcp:${server.serverKey}`,
      model: "mcp_remote",
      route: "mcp_execution",
      executionMode: "manual",
      requestCount: 1,
      status: "error",
      errorMessage: safeMsg,
    });

    return {
      ok: false,
      summary: safeMsg,
      errorCategory: "transport_error",
      durationMs: Date.now() - startedAt,
    };
  }
}

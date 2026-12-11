import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLogs,
  agentApprovals,
  mcpServers,
  mcpTools,
  type McpServerRow,
  type McpToolRow,
} from "@/db/schema";
import { decryptSecret, encryptSecret } from "@/core/integrations/crypto";
import { JawirMcpClient } from "@/core/mcp/client";
import {
  buildNamespacedMcpToolId,
  classifyMcpToolRisk,
  computeMcpSchemaFingerprint,
  normalizeMcpServerKey,
  redactMcpSecrets,
  validateMcpEndpointUrl,
} from "@/core/mcp/pure";
import type { McpAuthType, McpTransport } from "@/core/mcp/types";

export async function registerMcpServer(input: {
  ownerId: string;
  displayName: string;
  endpointUrl: string;
  provider?: string;
  authType?: McpAuthType;
  credentialToken?: string;
  costClassification?: "free_rp0" | "potential_paid";
}): Promise<McpServerRow> {
  const urlCheck = validateMcpEndpointUrl(input.endpointUrl);
  if (!urlCheck.ok) {
    throw new Error(urlCheck.reason);
  }

  const serverKey = normalizeMcpServerKey(input.displayName);
  const encryptedCredential = input.credentialToken?.trim()
    ? encryptSecret(input.credentialToken.trim())
    : null;

  const [created] = await db
    .insert(mcpServers)
    .values({
      ownerId: input.ownerId,
      serverKey,
      displayName: input.displayName.trim().slice(0, 80),
      endpointUrl: urlCheck.url.toString(),
      provider: input.provider?.trim().slice(0, 60) || "custom_remote",
      transport: "streamable_http",
      authType: input.authType ?? (encryptedCredential ? "bearer_token" : "none"),
      encryptedCredential,
      connectionStatus: "disconnected",
      costClassification: input.costClassification ?? "free_rp0",
      allowPaid: false,
      enabled: false, // Always disabled until explicitly tested & authorized
    })
    .returning();

  await db.insert(activityLogs).values({
    ownerId: input.ownerId,
    title: `MCP Server didaftarkan: ${created.displayName}`,
    detail: `Endpoint: ${created.endpointUrl} · Status awal: nonaktif`,
    category: "update",
    engine: "MCP Registry",
    status: "ok",
    aiCallsUsed: 0,
  });

  return created;
}

export async function testAndDiscoverMcpServer(input: {
  ownerId: string;
  serverId: string;
  transport?: McpTransport;
}): Promise<{
  server: McpServerRow;
  discoveredCount: number;
  invalidatedApprovalsCount: number;
}> {
  const [server] = await db
    .select()
    .from(mcpServers)
    .where(and(eq(mcpServers.id, input.serverId), eq(mcpServers.ownerId, input.ownerId)))
    .limit(1);

  if (!server) {
    throw new Error("Konfigurasi server MCP tidak ditemukan.");
  }

  if (server.costClassification === "potential_paid" && !server.allowPaid) {
    throw new Error(
      "Server MCP berpotensi berbayar diblokir oleh kebijakan Free-First sampai diotorisasi."
    );
  }

  const client = new JawirMcpClient(input.transport);
  const authHeader = server.encryptedCredential
    ? `Bearer ${decryptSecret(server.encryptedCredential)}`
    : undefined;

  try {
    const init = await client.initializeAndNegotiate(server.endpointUrl, authHeader);
    const tools = await client.listTools(server.endpointUrl, {
      authHeader,
      protocolVersion: init.protocolVersion,
    });

    const existingTools = await db
      .select()
      .from(mcpTools)
      .where(and(eq(mcpTools.serverId, server.id), eq(mcpTools.ownerId, input.ownerId)));
    const existingByName = new Map(existingTools.map((t) => [t.toolName, t]));

    let invalidatedApprovalsCount = 0;

    for (const t of tools) {
      const fingerprint = computeMcpSchemaFingerprint({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
        outputSchema: t.outputSchema,
      });
      const risk = classifyMcpToolRisk({
        name: t.name,
        description: t.description,
        annotations: t.annotations,
      });
      const namespacedToolId = buildNamespacedMcpToolId(server.serverKey, t.name);
      const prev = existingByName.get(t.name);

      if (!prev) {
        await db.insert(mcpTools).values({
          ownerId: input.ownerId,
          serverId: server.id,
          namespacedToolId,
          toolName: t.name,
          description: t.description.slice(0, 400),
          inputSchemaJson: t.inputSchema,
          outputSchemaJson: t.outputSchema ?? null,
          schemaFingerprint: fingerprint,
          riskClassification: risk,
          approved: false,
          enabled: false,
        });
      } else {
        const schemaChanged = prev.schemaFingerprint !== fingerprint;
        if (schemaChanged && prev.approved) {
          invalidatedApprovalsCount += 1;
        }
        await db
          .update(mcpTools)
          .set({
            namespacedToolId,
            description: t.description.slice(0, 400),
            inputSchemaJson: t.inputSchema,
            outputSchemaJson: t.outputSchema ?? null,
            schemaFingerprint: fingerprint,
            riskClassification: risk,
            // Material schema change automatically revokes prior approval
            approved: schemaChanged ? false : prev.approved,
            enabled: schemaChanged ? false : prev.enabled,
            approvedAt: schemaChanged ? null : prev.approvedAt,
            updatedAt: new Date(),
          })
          .where(eq(mcpTools.id, prev.id));
      }
    }

    const [updatedServer] = await db
      .update(mcpServers)
      .set({
        connectionStatus: "connected",
        protocolVersion: init.protocolVersion,
        discoveredCapabilities: init.capabilities ?? {},
        lastConnectedAt: new Date(),
        lastError: null,
        updatedAt: new Date(),
      })
      .where(eq(mcpServers.id, server.id))
      .returning();

    return {
      server: updatedServer,
      discoveredCount: tools.length,
      invalidatedApprovalsCount,
    };
  } catch (err) {
    const safeMsg = redactMcpSecrets(
      err instanceof Error ? err.message : "Koneksi MCP gagal."
    ).slice(0, 240);
    await db
      .update(mcpServers)
      .set({
        connectionStatus: "error",
        lastError: safeMsg,
        updatedAt: new Date(),
      })
      .where(eq(mcpServers.id, server.id));
    throw new Error(safeMsg);
  }
}

export async function setMcpToolAuthorization(input: {
  ownerId: string;
  toolId: string;
  enabled: boolean;
}): Promise<McpToolRow> {
  const [tool] = await db
    .select()
    .from(mcpTools)
    .where(and(eq(mcpTools.id, input.toolId), eq(mcpTools.ownerId, input.ownerId)))
    .limit(1);

  if (!tool) {
    throw new Error("Tool MCP tidak ditemukan.");
  }

  if (input.enabled && tool.riskClassification === "unknown_risk") {
    throw new Error(
      "Tool dengan klasifikasi risiko tidak diketahui (unknown_risk) tidak dapat diaktifkan."
    );
  }

  const [updated] = await db
    .update(mcpTools)
    .set({
      approved: input.enabled ? true : tool.approved,
      approvedAt: input.enabled ? new Date() : tool.approvedAt,
      enabled: input.enabled,
      updatedAt: new Date(),
    })
    .where(eq(mcpTools.id, tool.id))
    .returning();

  return updated;
}

export async function revokeMcpServerConnection(input: {
  ownerId: string;
  serverId: string;
  deleteConfig?: boolean;
}): Promise<void> {
  const [server] = await db
    .select()
    .from(mcpServers)
    .where(and(eq(mcpServers.id, input.serverId), eq(mcpServers.ownerId, input.ownerId)))
    .limit(1);

  if (!server) return;

  // Cancel any pending approvals referencing this MCP server namespace
  const pendingApprovals = await db
    .select({ id: agentApprovals.id, actionType: agentApprovals.actionType })
    .from(agentApprovals)
    .where(
      and(
        eq(agentApprovals.ownerId, input.ownerId),
        eq(agentApprovals.status, "pending")
      )
    );
  const prefix = `mcp.${server.serverKey}.`;
  for (const app of pendingApprovals) {
    if (app.actionType.startsWith(prefix)) {
      await db
        .update(agentApprovals)
        .set({ status: "rejected" })
        .where(eq(agentApprovals.id, app.id));
    }
  }

  if (input.deleteConfig) {
    await db
      .delete(mcpServers)
      .where(and(eq(mcpServers.id, server.id), eq(mcpServers.ownerId, input.ownerId)));
    return;
  }

  await db
    .update(mcpTools)
    .set({ enabled: false, updatedAt: new Date() })
    .where(eq(mcpTools.serverId, server.id));

  await db
    .update(mcpServers)
    .set({
      enabled: false,
      connectionStatus: "revoked",
      encryptedCredential: null,
      updatedAt: new Date(),
    })
    .where(eq(mcpServers.id, server.id));
}

export async function listMcpServersForOwner(ownerId: string) {
  const [servers, tools] = await Promise.all([
    db
      .select()
      .from(mcpServers)
      .where(eq(mcpServers.ownerId, ownerId))
      .orderBy(desc(mcpServers.updatedAt)),
    db
      .select()
      .from(mcpTools)
      .where(eq(mcpTools.ownerId, ownerId))
      .orderBy(desc(mcpTools.updatedAt)),
  ]);

  return { servers, tools };
}

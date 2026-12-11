"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { mcpServers } from "@/db/schema";
import {
  registerMcpServer,
  revokeMcpServerConnection,
  setMcpToolAuthorization,
  testAndDiscoverMcpServer,
} from "@/core/mcp/registry";
import type { McpAuthType } from "@/core/mcp/types";
import { requireOwnerForAction } from "@/lib/auth/owner";

type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function registerMcpServerAction(input: {
  displayName: string;
  endpointUrl: string;
  provider?: string;
  authType?: McpAuthType;
  credentialToken?: string;
  costClassification?: "free_rp0" | "potential_paid";
}): Promise<ActionResult<{ id: string }>> {
  try {
    const owner = await requireOwnerForAction();
    const row = await registerMcpServer({
      ownerId: owner.userId,
      ...input,
    });
    revalidatePath("/settings/capabilities/mcp");
    return { ok: true, data: { id: row.id } };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal mendaftarkan server MCP.",
    };
  }
}

export async function testAndDiscoverMcpServerAction(
  serverId: string
): Promise<ActionResult<{ discoveredCount: number; invalidatedApprovalsCount: number }>> {
  try {
    const owner = await requireOwnerForAction();
    const res = await testAndDiscoverMcpServer({
      ownerId: owner.userId,
      serverId,
    });
    revalidatePath("/settings/capabilities/mcp");
    return {
      ok: true,
      data: {
        discoveredCount: res.discoveredCount,
        invalidatedApprovalsCount: res.invalidatedApprovalsCount,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal menguji koneksi MCP.",
    };
  }
}

export async function toggleMcpServerEnabledAction(
  serverId: string,
  enabled: boolean
): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    await db
      .update(mcpServers)
      .set({ enabled, updatedAt: new Date() })
      .where(and(eq(mcpServers.id, serverId), eq(mcpServers.ownerId, owner.userId)));
    revalidatePath("/settings/capabilities/mcp");
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal mengubah status server MCP.",
    };
  }
}

export async function toggleMcpToolAuthorizationAction(
  toolId: string,
  enabled: boolean
): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    await setMcpToolAuthorization({
      ownerId: owner.userId,
      toolId,
      enabled,
    });
    revalidatePath("/settings/capabilities/mcp");
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal mengubah izin tool MCP.",
    };
  }
}

export async function revokeMcpServerAction(
  serverId: string,
  deleteConfig = false
): Promise<ActionResult> {
  try {
    const owner = await requireOwnerForAction();
    await revokeMcpServerConnection({
      ownerId: owner.userId,
      serverId,
      deleteConfig,
    });
    revalidatePath("/settings/capabilities/mcp");
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal memutus koneksi MCP.",
    };
  }
}

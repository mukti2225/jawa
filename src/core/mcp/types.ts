export const SUPPORTED_MCP_PROTOCOL_VERSIONS = [
  "2026-07-28",
  "2025-11-25",
  "2025-06-18",
  "2025-03-26",
] as const;

export type McpProtocolVersion = (typeof SUPPORTED_MCP_PROTOCOL_VERSIONS)[number];

export const MCP_RISK_LEVELS = [
  "read_only",
  "low_risk_mutation",
  "medium_risk_mutation",
  "high_risk_mutation",
  "unknown_risk",
] as const;

export type McpToolRiskLevel = (typeof MCP_RISK_LEVELS)[number];

export type McpAuthType = "none" | "bearer_token" | "oauth2";

export interface McpDiscoveredTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  outputSchema?: Record<string, unknown> | null;
  annotations?: Record<string, unknown>;
}

export interface McpDiscoveredResource {
  uri: string;
  name: string;
  mimeType?: string;
  size?: number;
}

export interface McpInitializeResult {
  protocolVersion: string;
  serverInfo?: { name?: string; version?: string };
  capabilities: Record<string, unknown>;
}

export interface McpTransport {
  sendJsonRpc<T = unknown>(
    endpointUrl: string,
    payload: Record<string, unknown>,
    options?: {
      authHeader?: string;
      protocolVersion?: string;
      timeoutMs?: number;
    }
  ): Promise<T>;
}

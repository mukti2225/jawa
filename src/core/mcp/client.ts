import https from "node:https";
import zlib from "node:zlib";
import { assertPublicDnsResolution } from "@/core/research/ssrf";
import {
  isSupportedMcpProtocolVersion,
  validateMcpEndpointUrl,
} from "@/core/mcp/pure";
import type {
  McpDiscoveredResource,
  McpDiscoveredTool,
  McpInitializeResult,
  McpTransport,
} from "@/core/mcp/types";

const MCP_REQUEST_TIMEOUT_MS = 10_000;
const MCP_MAX_RESPONSE_BYTES = 1_500_000; // 1.5 MB
const MCP_MAX_TOOLS = 50;

function createPinnedLookup(validated: { address: string; family: 4 | 6 }) {
  return (
    _hostname: string,
    options:
      | { all?: boolean }
      | ((err: NodeJS.ErrnoException | null, address: string, family: number) => void),
    cb?: (
      err: NodeJS.ErrnoException | null,
      address: string | Array<{ address: string; family: number }>,
      family?: number
    ) => void
  ) => {
    if (typeof options === "function") {
      options(null, validated.address, validated.family);
      return;
    }
    if (options?.all && cb) {
      cb(null, [{ address: validated.address, family: validated.family }]);
      return;
    }
    if (cb) {
      cb(null, validated.address, validated.family);
    }
  };
}

/**
 * Parses either application/json or text/event-stream (Streamable HTTP) JSON-RPC responses.
 */
export function parseStreamableHttpJsonRpc(
  rawBody: string,
  contentType: string
): Record<string, unknown> {
  const ct = contentType.toLowerCase();
  if (ct.includes("text/event-stream")) {
    const lines = rawBody.split(/\r?\n/);
    let lastJson: Record<string, unknown> | null = null;
    for (const line of lines) {
      if (line.startsWith("data:")) {
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const parsed = JSON.parse(payload) as Record<string, unknown>;
          if ("result" in parsed || "error" in parsed) {
            lastJson = parsed;
          }
        } catch {
          // ignore partial SSE comment/heartbeat
        }
      }
    }
    if (!lastJson) {
      throw new Error("Respons SSE MCP tidak mengandung payload JSON-RPC yang valid.");
    }
    return lastJson;
  }

  const parsed = JSON.parse(rawBody) as Record<string, unknown>;
  if (Array.isArray(parsed)) {
    return (parsed[0] as Record<string, unknown>) ?? {};
  }
  return parsed;
}

/**
 * SSRF-hardened Streamable HTTP Transport for Remote MCP over HTTPS:
 * - Enforces HTTPS port 443 and public DNS resolution
 * - Binds TCP connection directly to validated public IP (anti-DNS rebinding)
 * - Strict TLS certificate validation (rejectUnauthorized: true)
 * - Blocks redirects so Bearer credentials never leak cross-origin
 * - Enforces 1.5 MB decompressed size limit and 10s timeout
 */
export class SsrfSafeStreamableHttpTransport implements McpTransport {
  async sendJsonRpc<T = unknown>(
    endpointUrl: string,
    payload: Record<string, unknown>,
    options?: {
      authHeader?: string;
      protocolVersion?: string;
      timeoutMs?: number;
    }
  ): Promise<T> {
    const urlCheck = validateMcpEndpointUrl(endpointUrl);
    if (!urlCheck.ok) {
      throw new Error(urlCheck.reason);
    }

    const validatedIp = await assertPublicDnsResolution(urlCheck.url.hostname);
    const bodyString = JSON.stringify(payload);
    const timeoutMs = options?.timeoutMs ?? MCP_REQUEST_TIMEOUT_MS;

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "Accept-Encoding": "gzip, deflate, br",
      "Content-Length": String(Buffer.byteLength(bodyString)),
      "User-Agent": "JAWIR-MCP-Client/1.0 (+https://ai-jawir.vercel.app)",
    };

    if (options?.authHeader) {
      headers.Authorization = options.authHeader;
    }
    if (options?.protocolVersion) {
      headers["MCP-Protocol-Version"] = options.protocolVersion;
    }

    const raw = await new Promise<{
      statusCode: number;
      contentType: string;
      body: string;
    }>((resolve, reject) => {
      const req = https.request(
        {
          protocol: "https:",
          hostname: urlCheck.url.hostname,
          port: 443,
          path: `${urlCheck.url.pathname}${urlCheck.url.search}`,
          method: "POST",
          headers,
          lookup: createPinnedLookup(validatedIp) as never,
          rejectUnauthorized: true,
          servername: urlCheck.url.hostname,
          timeout: timeoutMs,
        },
        (res) => {
          const statusCode = res.statusCode ?? 0;
          if (statusCode >= 300 && statusCode < 400) {
            res.resume();
            reject(
              new Error(
                "Redirect pada endpoint MCP ditolak untuk mencegah kebocoran kredensial."
              )
            );
            return;
          }

          const encoding = String(res.headers["content-encoding"] ?? "")
            .toLowerCase()
            .trim();
          let stream: NodeJS.ReadableStream = res;
          if (encoding === "gzip") {
            stream = res.pipe(zlib.createGunzip());
          } else if (encoding === "deflate") {
            stream = res.pipe(zlib.createInflate());
          } else if (encoding === "br") {
            stream = res.pipe(zlib.createBrotliDecompress());
          }

          const chunks: Buffer[] = [];
          let totalBytes = 0;

          stream.on("data", (chunk: Buffer) => {
            totalBytes += chunk.length;
            if (totalBytes > MCP_MAX_RESPONSE_BYTES) {
              res.destroy();
              reject(new Error("Respons MCP melebihi batas ukuran 1.5 MB."));
              return;
            }
            chunks.push(chunk);
          });

          stream.on("end", () => {
            resolve({
              statusCode,
              contentType: String(res.headers["content-type"] ?? "application/json"),
              body: Buffer.concat(chunks).toString("utf8"),
            });
          });

          stream.on("error", reject);
        }
      );

      req.on("timeout", () => {
        req.destroy(new Error("Permintaan ke server MCP melebihi batas waktu."));
      });
      req.on("error", reject);
      req.write(bodyString);
      req.end();
    });

    if (raw.statusCode === 401 || raw.statusCode === 403) {
      throw new Error(`Autentikasi server MCP ditolak (HTTP ${raw.statusCode}).`);
    }
    if (raw.statusCode < 200 || raw.statusCode >= 300) {
      throw new Error(`Server MCP mengembalikan HTTP ${raw.statusCode}.`);
    }

    const rpc = parseStreamableHttpJsonRpc(raw.body, raw.contentType);
    if (rpc.error && typeof rpc.error === "object") {
      const errObj = rpc.error as { code?: number; message?: string };
      throw new Error(
        `MCP RPC error (${errObj.code ?? "unknown"}): ${String(errObj.message ?? "galat").slice(0, 160)}`
      );
    }

    return (rpc.result ?? {}) as T;
  }
}

export class JawirMcpClient {
  private readonly transport: McpTransport;
  private reqCounter = 1;

  constructor(transport?: McpTransport) {
    this.transport = transport ?? new SsrfSafeStreamableHttpTransport();
  }

  private nextId(): number {
    return this.reqCounter++;
  }

  /**
   * Negotiates protocol version & capabilities.
   * Explicitly disables sampling, elicitation, and roots.
   */
  async initializeAndNegotiate(
    endpointUrl: string,
    authHeader?: string
  ): Promise<McpInitializeResult> {
    const result = await this.transport.sendJsonRpc<McpInitializeResult>(
      endpointUrl,
      {
        jsonrpc: "2.0",
        id: this.nextId(),
        method: "initialize",
        params: {
          protocolVersion: "2025-11-25",
          capabilities: {}, // sampling, elicitation, and roots intentionally disabled
          clientInfo: {
            name: "JAWIR",
            version: "1.0.0",
          },
        },
      },
      { authHeader }
    );

    if (!isSupportedMcpProtocolVersion(result.protocolVersion)) {
      throw new Error(
        `Versi protokol MCP tidak didukung: ${result.protocolVersion ?? "tidak diketahui"}`
      );
    }

    return result;
  }

  async listTools(
    endpointUrl: string,
    options?: { authHeader?: string; protocolVersion?: string }
  ): Promise<McpDiscoveredTool[]> {
    const collected: McpDiscoveredTool[] = [];
    let cursor: string | undefined;

    for (let page = 0; page < 5; page++) {
      const res = await this.transport.sendJsonRpc<{
        tools?: McpDiscoveredTool[];
        nextCursor?: string;
      }>(
        endpointUrl,
        {
          jsonrpc: "2.0",
          id: this.nextId(),
          method: "tools/list",
          params: cursor ? { cursor } : {},
        },
        options
      );

      for (const tool of res.tools ?? []) {
        if (!tool.name) continue;
        collected.push({
          name: tool.name,
          description: tool.description ?? "",
          inputSchema: tool.inputSchema ?? { type: "object" },
          outputSchema: tool.outputSchema ?? null,
          annotations: tool.annotations,
        });
        if (collected.length >= MCP_MAX_TOOLS) {
          return collected;
        }
      }

      if (!res.nextCursor) break;
      cursor = res.nextCursor;
    }

    return collected;
  }

  async callTool(
    endpointUrl: string,
    toolName: string,
    args: Record<string, unknown>,
    options?: { authHeader?: string; protocolVersion?: string; timeoutMs?: number }
  ): Promise<{
    content: Array<{ type: string; text?: string }>;
    isError?: boolean;
  }> {
    return this.transport.sendJsonRpc(
      endpointUrl,
      {
        jsonrpc: "2.0",
        id: this.nextId(),
        method: "tools/call",
        params: {
          name: toolName,
          arguments: args,
        },
      },
      options
    );
  }

  async listResources(
    endpointUrl: string,
    options?: { authHeader?: string; protocolVersion?: string }
  ): Promise<McpDiscoveredResource[]> {
    const res = await this.transport.sendJsonRpc<{
      resources?: McpDiscoveredResource[];
    }>(
      endpointUrl,
      {
        jsonrpc: "2.0",
        id: this.nextId(),
        method: "resources/list",
        params: {},
      },
      options
    );
    return (res.resources ?? []).slice(0, 25);
  }
}

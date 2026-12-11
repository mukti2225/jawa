import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { Transform } from "node:stream";
import zlib from "node:zlib";

const MAX_REDIRECT_HOPS = 3;
const DEFAULT_TIMEOUT_MS = 8000;
const MAX_RESPONSE_BYTES = 1_500_000; // 1.5 MB (both compressed & decompressed)

const ALLOWED_CONTENT_TYPES = [
  "text/html",
  "text/plain",
  "application/xhtml+xml",
  "application/rss+xml",
  "application/atom+xml",
  "application/xml",
  "text/xml",
];

function isIpv4PrivateOrReserved(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number.parseInt(p, 10));
  if (
    parts.length !== 4 ||
    parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
  ) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 127) return true; // Loopback 127.0.0.0/8
  if (a === 169 && b === 254) return true; // Link-local & cloud metadata 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // Private 172.16.0.0/12
  if (a === 192 && b === 168) return true; // Private 192.168.0.0/16
  if (a === 192 && b === 0 && parts[2] === 0) return true;
  if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmark 198.18.0.0/15
  if (a === 198 && b === 51 && parts[2] === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && parts[2] === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // Multicast & Reserved
  return false;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!ip) return true;

  if (net.isIPv4(ip)) {
    return isIpv4PrivateOrReserved(ip);
  }

  if (net.isIPv6(ip)) {
    if (ip === "::" || ip === "::1") return true;
    if (ip.startsWith("::ffff:")) {
      const tail = ip.slice(7);
      if (net.isIPv4(tail)) {
        return isIpv4PrivateOrReserved(tail);
      }
      const hexMatch = tail.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
      if (hexMatch) {
        const hi = Number.parseInt(hexMatch[1], 16);
        const lo = Number.parseInt(hexMatch[2], 16);
        const ipv4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
        return isIpv4PrivateOrReserved(ipv4);
      }
      return true;
    }
    if (/^f[cd][0-9a-f]{2}:/.test(ip) || /^f[cd][0-9a-f]{2}$/.test(ip)) return true;
    if (/^fe[89ab][0-9a-f]:/.test(ip)) return true;
    if (ip.startsWith("ff")) return true;
    return false;
  }

  return true;
}

export function validatePublicUrl(rawUrl: string): {
  ok: true;
  url: URL;
} | {
  ok: false;
  reason: string;
} {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, reason: "Format URL tidak valid." };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, reason: "Hanya protokol HTTP dan HTTPS yang diizinkan." };
  }

  // Safe port policy: allow only standard 80 (HTTP) or 443 (HTTPS)
  if (parsed.port) {
    const allowedPort = parsed.protocol === "https:" ? "443" : "80";
    if (parsed.port !== allowedPort) {
      return {
        ok: false,
        reason: `Port ${parsed.port} tidak diizinkan oleh kebijakan keamanan.`,
      };
    }
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: "URL dengan kredensial tertanam ditolak." };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    return { ok: false, reason: "Host lokal atau internal tidak diizinkan." };
  }

  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) {
    return { ok: false, reason: "Alamat IP numerik yang disamarkan ditolak." };
  }
  if (/^0\d+\./.test(host)) {
    return { ok: false, reason: "Alamat IP oktal tidak diizinkan." };
  }

  if (net.isIP(host.replace(/^\[|\]$/g, ""))) {
    if (isPrivateOrReservedIp(host)) {
      return { ok: false, reason: "Alamat IP privat atau reserved diblokir." };
    }
  }

  return { ok: true, url: parsed };
}

export async function assertPublicDnsResolution(hostname: string): Promise<{
  address: string;
  family: 4 | 6;
}> {
  const cleanHost = hostname.replace(/^\[|\]$/g, "");
  const ipType = net.isIP(cleanHost);
  if (ipType === 4 || ipType === 6) {
    if (isPrivateOrReservedIp(cleanHost)) {
      throw new Error("Akses ke alamat IP privat atau loopback diblokir.");
    }
    return { address: cleanHost, family: ipType };
  }

  const records = await dns.lookup(cleanHost, { all: true, verbatim: true });
  if (records.length === 0) {
    throw new Error("DNS tidak menghasilkan alamat IP publik yang valid.");
  }

  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error(
        "Resolusi DNS mengarah ke alamat IP privat/reserved (SSRF diblokir)."
      );
    }
  }

  const first = records[0];
  return {
    address: first.address,
    family: first.family === 6 ? 6 : 4,
  };
}

export interface SafeFetchResult {
  finalUrl: string;
  contentType: string;
  body: string;
  truncated: boolean;
  redirectCount: number;
}

function createPinnedLookup(validated: { address: string; family: 4 | 6 }) {
  return (
    _hostname: string,
    options: { all?: boolean } | ((err: NodeJS.ErrnoException | null, address: string, family: number) => void),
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

async function singlePinnedRequest(
  targetUrl: URL,
  validatedIp: { address: string; family: 4 | 6 },
  timeoutMs: number,
  maxBytes: number,
  acceptHeader: string
): Promise<{
  statusCode: number;
  headers: http.IncomingHttpHeaders;
  body: string;
  truncated: boolean;
}> {
  return new Promise((resolve, reject) => {
    const isHttps = targetUrl.protocol === "https:";
    const transport = isHttps ? https : http;
    const pinnedLookup = createPinnedLookup(validatedIp);

    const req = transport.request(
      {
        protocol: targetUrl.protocol,
        hostname: targetUrl.hostname,
        port: targetUrl.port || (isHttps ? 443 : 80),
        path: `${targetUrl.pathname}${targetUrl.search}`,
        method: "GET",
        headers: {
          "User-Agent": "JAWIR-ResearchBot/1.0 (+https://ai-jawir.vercel.app)",
          Accept: acceptHeader,
          "Accept-Encoding": "gzip, deflate, br",
        },
        lookup: pinnedLookup as never,
        timeout: timeoutMs,
        ...(isHttps
          ? {
              rejectUnauthorized: true,
              servername: targetUrl.hostname,
            }
          : {}),
      },
      (res) => {
        const statusCode = res.statusCode ?? 0;

        if (statusCode >= 300 && statusCode < 400) {
          res.resume();
          resolve({
            statusCode,
            headers: res.headers,
            body: "",
            truncated: false,
          });
          return;
        }

        if (statusCode < 200 || statusCode >= 300) {
          res.resume();
          reject(
            new Error(`Gagal mengambil halaman publik (HTTP ${statusCode}).`)
          );
          return;
        }

        const rawCt = String(res.headers["content-type"] ?? "").toLowerCase();
        const mimeOnly = rawCt.split(";")[0]?.trim() ?? "";
        if (
          mimeOnly &&
          !ALLOWED_CONTENT_TYPES.some((allowed) => mimeOnly === allowed)
        ) {
          res.destroy();
          reject(
            new Error(
              `Tipe konten tidak didukung untuk pembacaan riset (${mimeOnly}).`
            )
          );
          return;
        }

        const encoding = String(
          res.headers["content-encoding"] ?? ""
        ).toLowerCase();

        let stream: NodeJS.ReadableStream = res;
        if (encoding === "gzip") {
          stream = res.pipe(zlib.createGunzip());
        } else if (encoding === "deflate") {
          stream = res.pipe(zlib.createInflate());
        } else if (encoding === "br") {
          stream = res.pipe(zlib.createBrotliDecompress());
        }

        const chunks: Buffer[] = [];
        let decompressedBytes = 0;
        let truncated = false;

        const limiter = new Transform({
          transform(chunk: Buffer, _enc, done) {
            if (decompressedBytes + chunk.length > maxBytes) {
              const remaining = Math.max(0, maxBytes - decompressedBytes);
              if (remaining > 0) {
                chunks.push(chunk.subarray(0, remaining));
                decompressedBytes += remaining;
              }
              truncated = true;
              res.destroy();
              this.end();
              done();
              return;
            }
            chunks.push(chunk);
            decompressedBytes += chunk.length;
            done();
          },
        });

        stream
          .pipe(limiter)
          .on("finish", () => {
            resolve({
              statusCode,
              headers: res.headers,
              body: Buffer.concat(chunks).toString("utf8"),
              truncated,
            });
          })
          .on("error", (err) => {
            if (truncated) {
              resolve({
                statusCode,
                headers: res.headers,
                body: Buffer.concat(chunks).toString("utf8"),
                truncated: true,
              });
              return;
            }
            reject(err);
          });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error("Permintaan ke URL publik melebihi batas waktu."));
    });
    req.on("error", reject);
    req.end();
  });
}

/**
 * SSRF-hardened public HTTP(S) fetch with:
 * - Safe port policy (80/443 only)
 * - Connection-time IP binding (custom lookup prevents DNS rebinding TOCTOU)
 * - Strict TLS certificate verification
 * - Manual redirect validation (max 3 hops)
 * - Streaming + decompressed size limits (1.5 MB anti-zip-bomb)
 * - Zero internal auth/cookie headers
 */
export async function safePublicFetch(
  rawUrl: string,
  options?: {
    timeoutMs?: number;
    maxBytes?: number;
    acceptHeader?: string;
  }
): Promise<SafeFetchResult> {
  let currentUrl = rawUrl;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options?.maxBytes ?? MAX_RESPONSE_BYTES;
  const acceptHeader =
    options?.acceptHeader ??
    "text/html,application/xhtml+xml,application/rss+xml,application/atom+xml,application/xml,text/plain;q=0.8";

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    const check = validatePublicUrl(currentUrl);
    if (!check.ok) {
      throw new Error(check.reason);
    }

    const validatedIp = await assertPublicDnsResolution(check.url.hostname);
    const res = await singlePinnedRequest(
      check.url,
      validatedIp,
      timeoutMs,
      maxBytes,
      acceptHeader
    );

    if (res.statusCode >= 300 && res.statusCode < 400) {
      const location = res.headers.location;
      if (!location) {
        throw new Error("Redirect tidak memiliki header tujuan.");
      }
      if (hop === MAX_REDIRECT_HOPS) {
        throw new Error("Terlalu banyak redirect pada URL tujuan.");
      }
      currentUrl = new URL(location, check.url).toString();
      continue;
    }

    const rawCt = String(res.headers["content-type"] ?? "").toLowerCase();
    const mimeOnly = rawCt.split(";")[0]?.trim() ?? "";

    return {
      finalUrl: check.url.toString(),
      contentType: mimeOnly || "text/plain",
      body: res.body,
      truncated: res.truncated,
      redirectCount: hop,
    };
  }

  throw new Error("Permintaan melebihi batas redirect.");
}

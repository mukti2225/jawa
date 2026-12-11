import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { generateText } from "ai";
import { getSearchModelConfig } from "@/core/ai/provider";
import {
  extractWebPageContent,
  hasVerifiedCitationEvidence,
  isAllowedByRobotsTxt,
  parseRssFeedXml,
} from "@/core/research/pure";
import { safePublicFetch } from "@/core/research/ssrf";
import type {
  RetrievedWebContent,
  RssFeedEntry,
  SearchProviderCapability,
  SearchQuery,
  SearchResultItem,
} from "@/core/research/types";

export interface CuratedRssFeed {
  id: string;
  label: string;
  url: string;
  category: string;
  enabled: boolean;
}

export const DEFAULT_RSS_FEEDS: CuratedRssFeed[] = [
  {
    id: "nextjs-blog",
    label: "Next.js Blog",
    url: "https://nextjs.org/feed.xml",
    category: "teknologi",
    enabled: false,
  },
  {
    id: "vercel-blog",
    label: "Vercel Blog",
    url: "https://vercel.com/atom",
    category: "teknologi",
    enabled: false,
  },
];

export function isGeminiSearchGroundingEnabled(): boolean {
  const cfg = getSearchModelConfig();
  return (
    cfg.groundingEnabled &&
    Boolean(
      process.env.GEMINI_API_KEY?.trim() ||
        process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()
    )
  );
}

export function getSearchProviderCapabilities(): SearchProviderCapability[] {
  const cfg = getSearchModelConfig();
  const groundingEnabled = isGeminiSearchGroundingEnabled();
  return [
    {
      id: "gemini_grounding",
      label: `Google Search Grounding (${cfg.searchModel})`,
      enabled: groundingEnabled,
      supportsGeneralWebSearch: true,
      supportsUrlReading: false,
      supportsRss: false,
      costTier: "free_quota_then_paid",
      privacyNote:
        "Hanya query publik yang dikirim; tidak menyertakan ingatan sensitif atau data Gmail/Drive.",
      limitationNote: groundingEnabled
        ? `Aktif menggunakan ${cfg.searchModel} (${cfg.allowPaid ? "berbayar diizinkan" : "dibatasi Free-Only Rp0"}).`
        : `Nonaktif secara default (${cfg.searchModel}) hingga GEMINI_SEARCH_GROUNDING_ENABLED=true.`,
    },
    {
      id: "public_web_reader",
      label: "Public Web Reader (SSRF-Protected)",
      enabled: true,
      supportsGeneralWebSearch: false,
      supportsUrlReading: true,
      supportsRss: false,
      costTier: "free_rp0",
      privacyNote:
        "Connection-time IP binding, port 80/443, TLS verified, tanpa cookies internal, menghormati robots.txt & noarchive.",
      limitationNote: "Hanya membaca URL publik spesifik yang diberikan pengguna.",
    },
    {
      id: "rss",
      label: "RSS Intelligence",
      enabled: true,
      supportsGeneralWebSearch: false,
      supportsUrlReading: false,
      supportsRss: true,
      costTier: "free_rp0",
      privacyNote:
        "Parser XML deterministik tanpa resolusi entitas eksternal (anti-XXE).",
      limitationNote: "Terbatas pada feed RSS/Atom yang diikuti, bukan pencarian internet umum.",
    },
    {
      id: "research_cache",
      label: "Research Cache",
      enabled: true,
      supportsGeneralWebSearch: false,
      supportsUrlReading: false,
      supportsRss: false,
      costTier: "free_rp0",
      privacyNote: "Cache berbatas TTL 15 menit per pemilik; menghormati directive noarchive.",
    },
  ];
}

export async function readPublicWebPage(
  url: string
): Promise<RetrievedWebContent & { requestsMade: number }> {
  const parsed = new URL(url);
  let requestsMade = 0;
  // Best-effort robots.txt check using the same SSRF-hardened transport
  try {
    const robotsUrl = `${parsed.origin}/robots.txt`;
    requestsMade += 1;
    const robotsRes = await safePublicFetch(robotsUrl, {
      timeoutMs: 3000,
      maxBytes: 64_000,
      acceptHeader: "text/plain",
    });
    requestsMade += robotsRes.redirectCount;
    if (!isAllowedByRobotsTxt(robotsRes.body, parsed.pathname)) {
      throw new Error(
        `Akses dibatasi oleh robots.txt pada ${parsed.hostname}.`
      );
    }
  } catch (err) {
    if (
      err instanceof Error &&
      err.message.includes("robots.txt")
    ) {
      throw err;
    }
    // Missing/unreachable robots.txt does not block user-requested public URL reading
  }

  requestsMade += 1;
  const fetched = await safePublicFetch(url);
  requestsMade += fetched.redirectCount;
  const extracted = extractWebPageContent(fetched.body, fetched.finalUrl);

  return {
    url: fetched.finalUrl,
    canonicalUrl: extracted.canonicalUrl,
    domain: extracted.domain,
    title: extracted.title,
    mainText: extracted.mainText,
    author: extracted.author,
    publishedAt: extracted.publishedAt,
    updatedAt: extracted.updatedAt,
    retrievedAt: new Date().toISOString(),
    robotsDirectives: extracted.robotsDirectives,
    truncated: fetched.truncated,
    requestsMade,
  };
}

export async function fetchRssFeedEntries(
  feedUrl: string,
  category = "umum"
): Promise<{ entries: RssFeedEntry[]; requestsMade: number }> {
  const fetched = await safePublicFetch(feedUrl, {
    acceptHeader:
      "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9",
  });
  return {
    entries: parseRssFeedXml(fetched.body, fetched.finalUrl, category),
    requestsMade: 1 + fetched.redirectCount,
  };
}

export class SearchProviderError extends Error {
  readonly usageStatus: "rate_limited" | "quota_exhausted" | "error";

  constructor(
    message: string,
    usageStatus: "rate_limited" | "quota_exhausted" | "error"
  ) {
    super(message);
    this.name = "SearchProviderError";
    this.usageStatus = usageStatus;
  }
}

function classifyGeminiSearchError(
  err: unknown,
  modelName: string
): SearchProviderError {
  const rawMsg = err instanceof Error ? err.message : String(err);
  const lower = rawMsg.toLowerCase();
  const statusCode =
    typeof err === "object" && err !== null && "statusCode" in err
      ? Number((err as { statusCode?: unknown }).statusCode)
      : undefined;

  if (
    statusCode === 404 ||
    lower.includes("404") ||
    lower.includes("no longer available") ||
    lower.includes("not found")
  ) {
    return new SearchProviderError(
      `Model pencarian ${modelName} tidak tersedia atau telah dihentikan oleh penyedia (404).`,
      "error"
    );
  }

  if (
    statusCode === 429 ||
    lower.includes("429") ||
    lower.includes("exceeded your current quota") ||
    lower.includes("resource_exhausted")
  ) {
    return new SearchProviderError(
      `Kuota Google Search Grounding pada ${modelName} habis atau belum tersedia pada Free Tier tanpa billing (429/Quota Exceeded).`,
      "quota_exhausted"
    );
  }

  if (lower.includes("rate limit") || lower.includes("too many requests")) {
    return new SearchProviderError(
      `Batas kecepatan permintaan ke ${modelName} tercapai sementara.`,
      "rate_limited"
    );
  }

  if (lower.includes("unsupported") || lower.includes("not supported")) {
    return new SearchProviderError(
      `Fitur Google Search Grounding tidak didukung pada model ${modelName} atau tier saat ini.`,
      "error"
    );
  }

  return new SearchProviderError(
    `Penyedia pencarian (${modelName}) sedang tidak tersedia: ${rawMsg.slice(0, 160)}`,
    "error"
  );
}

export async function searchWithGeminiGrounding(input: {
  query: SearchQuery;
  model?: string;
}): Promise<{
  summaryText: string;
  results: SearchResultItem[];
  searchQueriesCount: number;
  supportsCount: number;
  tokensUsed: number;
  hasVerifiedGrounding: boolean;
}> {
  const cfg = getSearchModelConfig();
  const apiKey =
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
  if (!apiKey || !isGeminiSearchGroundingEnabled()) {
    throw new SearchProviderError(
      "Google Search Grounding belum diaktifkan (GEMINI_SEARCH_GROUNDING_ENABLED=true).",
      "error"
    );
  }

  const targetModel = input.model?.trim() || cfg.searchModel;
  const google = createGoogleGenerativeAI({ apiKey });
  let result;
  try {
    result = await generateText({
      model: google(targetModel),
      system:
        "Ringkas hasil pencarian web secara faktual dalam Bahasa Indonesia. Jangan mengarang URL, judul, atau tanggal.",
      prompt: input.query.query,
      tools: {
        google_search: google.tools.googleSearch({}),
      },
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    throw classifyGeminiSearchError(err, targetModel);
  }

  const groundingMeta = (
    result.providerMetadata?.google as
      | {
          groundingMetadata?: {
            webSearchQueries?: string[];
            groundingChunks?: Array<{
              web?: { uri?: string; title?: string };
            }>;
            groundingSupports?: Array<{
              segment?: { text?: string };
              groundingChunkIndices?: number[];
            }>;
          };
        }
      | undefined
  )?.groundingMetadata;

  const nowIso = new Date().toISOString();
  const chunks = groundingMeta?.groundingChunks ?? [];
  const supports = groundingMeta?.groundingSupports ?? [];
  const supportedSnippets = new Map<number, string>();
  for (const sup of supports) {
    const segText = sup.segment?.text?.trim();
    for (const idx of sup.groundingChunkIndices ?? []) {
      if (segText && !supportedSnippets.has(idx)) {
        supportedSnippets.set(idx, segText);
      }
    }
  }

  const results: SearchResultItem[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const uri = chunk.web?.uri?.trim();
    if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
    seen.add(uri);
    let domain = "web";
    try {
      domain = new URL(uri).hostname;
    } catch {
      // ignore
    }
    const title = chunk.web?.title?.trim() || domain;
    const supportSnippet = supportedSnippets.get(i) ?? "";
    if (
      hasVerifiedCitationEvidence({
        url: uri,
        title,
        retrievedAt: nowIso,
        hasGroundingChunk: true,
        evidenceText: supportSnippet,
      })
    ) {
      results.push({
        title,
        url: uri,
        domain,
        snippet: supportSnippet,
        publishedAt: null,
        retrievedAt: nowIso,
        providerId: "gemini_grounding",
      });
    }
  }

  // Never report Web Search succeeded if Gemini answered from parametric memory without grounding chunks
  const hasVerifiedGrounding = results.length > 0;

  return {
    summaryText: hasVerifiedGrounding ? result.text.trim() : "",
    results,
    searchQueriesCount: groundingMeta?.webSearchQueries?.length ?? 1,
    supportsCount: supports.length,
    tokensUsed: result.totalUsage?.totalTokens ?? 0,
    hasVerifiedGrounding,
  };
}

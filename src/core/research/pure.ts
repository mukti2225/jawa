import type {
  ResearchMode,
  RssFeedEntry,
  SearchPreferenceMode,
  SearchQuery,
} from "./types.ts";

export interface SearchIntentDecision {
  shouldSearch: boolean;
  reason: string;
  researchMode: ResearchMode;
  explicitUrls: string[];
  language: "id" | "en" | "both";
}

const EXPLICIT_URL_REGEX = /https?:\/\/[^\s<>"')]+/gi;

const WEB_INTENT_KEYWORDS =
  /\b(terbaru|terkini|berita|news|harga|price|rilis|release|dokumentasi|docs|tren|trend|industri|industry|bandingkan|compare|riset|research|referensi desain|update terbaru|versi terbaru)\b/i;

const SENSITIVE_QUERY_STRIP = [
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  /\b(password|token|secret|api[_ ]?key|bearer)\b\s*[:=]?\s*\S+/gi,
];

export function extractUrlsFromPrompt(prompt: string): string[] {
  const matches = prompt.match(EXPLICIT_URL_REGEX) ?? [];
  return Array.from(new Set(matches)).slice(0, 3);
}

/**
 * Deterministic Search Intent Router (0 AI calls).
 * Respects user choice: "auto" | "on" | "off".
 */
export function classifySearchIntent(input: {
  prompt: string;
  preference?: SearchPreferenceMode;
}): SearchIntentDecision {
  const pref = input.preference ?? "auto";
  const explicitUrls = extractUrlsFromPrompt(input.prompt);

  if (pref === "off") {
    return {
      shouldSearch: false,
      reason: "Pencarian web dinonaktifkan oleh pengguna.",
      researchMode: "quick",
      explicitUrls,
      language: "id",
    };
  }

  const isDeep =
    /\b(riset|research|bandingkan|compare|analisis|laporan|tren|industri)\b/i.test(
      input.prompt
    ) || explicitUrls.length > 1;

  const isEnglish = /\b(the|what|how|latest|pricing|docs|comparison)\b/i.test(
    input.prompt
  );

  if (pref === "on") {
    return {
      shouldSearch: true,
      reason: "Mode Web aktif dipilih pengguna.",
      researchMode: isDeep ? "deep" : "quick",
      explicitUrls,
      language: isEnglish ? "both" : "id",
    };
  }

  // Auto mode: trigger only when URLs are present or explicit web/current-info intent is detected
  if (explicitUrls.length > 0 || WEB_INTENT_KEYWORDS.test(input.prompt)) {
    return {
      shouldSearch: true,
      reason:
        explicitUrls.length > 0
          ? "Terdapat URL publik yang perlu dibaca."
          : "Permintaan membutuhkan informasi terkini atau referensi publik.",
      researchMode: isDeep ? "deep" : "quick",
      explicitUrls,
      language: isEnglish ? "both" : "id",
    };
  }

  return {
    shouldSearch: false,
    reason: "Pertanyaan dapat dijawab tanpa pencarian web.",
    researchMode: "quick",
    explicitUrls: [],
    language: "id",
  };
}

/**
 * Public-safe query construction: strips emails, secrets, and personal identifiers.
 */
export function buildPublicSafeSearchQuery(input: {
  prompt: string;
  language?: "id" | "en";
  domainFilter?: string;
  freshnessDays?: number;
}): SearchQuery {
  let cleaned = input.prompt.replace(EXPLICIT_URL_REGEX, " ");
  for (const pat of SENSITIVE_QUERY_STRIP) {
    cleaned = cleaned.replace(pat, " ");
  }
  cleaned = cleaned.replace(/\s+/g, " ").trim().slice(0, 140);

  return {
    query: cleaned,
    language: input.language ?? "id",
    domainFilter: input.domainFilter,
    freshnessDays: input.freshnessDays,
  };
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function extractTagText(block: string, tagName: string): string | null {
  const regex = new RegExp(
    `<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`,
    "i"
  );
  const match = block.match(regex);
  if (!match?.[1]) return null;
  const cleaned = stripTags(match[1]);
  return cleaned || null;
}

/**
 * XXE-safe deterministic RSS 2.0 & Atom XML parser.
 * Rejects any XML containing <!DOCTYPE or <!ENTITY declarations.
 */
export function parseRssFeedXml(
  xml: string,
  feedUrl: string,
  category = "umum"
): RssFeedEntry[] {
  if (/<!\s*(DOCTYPE|ENTITY)\b/i.test(xml)) {
    throw new Error("XML feed ditolak karena mengandung deklarasi DOCTYPE/ENTITY yang tidak aman.");
  }

  let domain = "unknown";
  try {
    domain = new URL(feedUrl).hostname;
  } catch {
    // ignore
  }

  const feedTitle =
    extractTagText(xml, "title") ?? domain;

  const itemBlocks = [
    ...(xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? []),
    ...(xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? []),
  ];

  const seenUrls = new Set<string>();
  const entries: RssFeedEntry[] = [];

  for (const block of itemBlocks.slice(0, 20)) {
    const title = extractTagText(block, "title") ?? "Tanpa judul";
    const linkHrefMatch = block.match(/<link[^>]+href=["']([^"']+)["']/i);
    const rawLink =
      linkHrefMatch?.[1] ??
      extractTagText(block, "link") ??
      extractTagText(block, "id") ??
      "";
    const url = rawLink.trim();
    if (!url || !/^https?:\/\//i.test(url) || seenUrls.has(url)) continue;
    seenUrls.add(url);

    let entryDomain = domain;
    try {
      entryDomain = new URL(url).hostname;
    } catch {
      // keep feed domain
    }

    const summary = (
      extractTagText(block, "description") ??
      extractTagText(block, "summary") ??
      extractTagText(block, "content") ??
      ""
    ).slice(0, 400);

    const publishedAt =
      extractTagText(block, "pubDate") ??
      extractTagText(block, "published") ??
      extractTagText(block, "updated") ??
      null;

    const guid = extractTagText(block, "guid") ?? url;

    entries.push({
      id: guid,
      title,
      url,
      domain: entryDomain,
      summary,
      publishedAt,
      feedTitle,
      category,
    });
  }

  return entries;
}

export interface ExtractedRobotsDirectives {
  noindex: boolean;
  nofollow: boolean;
  noarchive: boolean;
}

/**
 * Evaluates robots.txt Disallow rules for User-agent: * or JAWIR-ResearchBot.
 */
export function isAllowedByRobotsTxt(
  robotsTxt: string,
  pathname: string
): boolean {
  const lines = robotsTxt.split(/\r?\n/);
  let inRelevantGroup = false;
  let sawUserAgent = false;

  for (const rawLine of lines) {
    const line = rawLine.split("#")[0]?.trim() ?? "";
    if (!line) {
      inRelevantGroup = false;
      sawUserAgent = false;
      continue;
    }

    const uaMatch = line.match(/^user-agent:\s*(.+)$/i);
    if (uaMatch) {
      const ua = uaMatch[1].trim().toLowerCase();
      if (!sawUserAgent) {
        inRelevantGroup = ua === "*" || ua.includes("jawir");
        sawUserAgent = true;
      } else if (ua === "*" || ua.includes("jawir")) {
        inRelevantGroup = true;
      }
      continue;
    }

    if (!inRelevantGroup) continue;

    const disallowMatch = line.match(/^disallow:\s*(.*)$/i);
    if (disallowMatch) {
      const rule = disallowMatch[1].trim();
      if (rule && (rule === "/" || pathname.startsWith(rule))) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Extracts title, metadata, granular robots directives (noindex/nofollow/noarchive),
 * and main readable text from HTML without executing any JavaScript.
 */
export function extractWebPageContent(html: string, url: string): {
  title: string;
  mainText: string;
  author: string | null;
  publishedAt: string | null;
  updatedAt: string | null;
  canonicalUrl: string;
  domain: string;
  robotsDirectives: ExtractedRobotsDirectives;
} {
  const domain = new URL(url).hostname;

  const robotsMeta =
    html.match(
      /<meta[^>]+name=["']robots["'][^>]+content=["']([^"']+)["']/i
    )?.[1] ?? "";
  const robotsLower = robotsMeta.toLowerCase();
  const hasNone = /\bnone\b/.test(robotsLower);
  const robotsDirectives: ExtractedRobotsDirectives = {
    noindex: hasNone || /\bnoindex\b/.test(robotsLower),
    nofollow: hasNone || /\bnofollow\b/.test(robotsLower),
    noarchive: hasNone || /\bnoarchive\b/.test(robotsLower),
  };

  const title =
    extractTagText(html, "title") ??
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1]?.trim() ??
    domain;

  const author =
    html.match(/<meta[^>]+name=["']author["'][^>]+content=["']([^"']+)["']/i)?.[1]?.trim() ??
    null;

  const publishedAt =
    html.match(/<meta[^>]+property=["']article:published_time["'][^>]+content=["']([^"']+)["']/i)?.[1]?.trim() ??
    null;

  const updatedAt =
    html.match(/<meta[^>]+property=["']article:modified_time["'][^>]+content=["']([^"']+)["']/i)?.[1]?.trim() ??
    null;

  const canonicalUrl =
    html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)?.[1]?.trim() ??
    url;

  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ");

  const mainText = stripTags(withoutScripts).slice(0, 6000);

  return {
    title: decodeHtmlEntities(title),
    mainText,
    author,
    publishedAt,
    updatedAt,
    canonicalUrl,
    domain,
    robotsDirectives,
  };
}

/**
 * Validates that a citation is backed by actual retrieved evidence rather than
 * a bare URL string.
 */
export function hasVerifiedCitationEvidence(input: {
  url: string;
  title: string;
  retrievedAt: string;
  evidenceText?: string;
  hasGroundingChunk?: boolean;
}): boolean {
  if (!/^https?:\/\//i.test(input.url.trim())) return false;
  if (!input.title.trim() || !input.retrievedAt.trim()) return false;
  return Boolean(
    input.hasGroundingChunk ||
      (input.evidenceText && input.evidenceText.trim().length >= 12)
  );
}

export function evaluateSourceCredibility(url: string): {
  sourceKind: "official_docs" | "primary" | "news" | "web";
  credibilityScore: number;
} {
  const host = new URL(url).hostname.toLowerCase();
  if (
    host.startsWith("docs.") ||
    host.includes("developer.") ||
    host.endsWith(".gov") ||
    host.endsWith(".go.id") ||
    host.endsWith(".edu") ||
    host.endsWith(".ac.id")
  ) {
    return { sourceKind: "official_docs", credibilityScore: 90 };
  }
  if (
    host.includes("github.com") ||
    host.includes("vercel.com") ||
    host.includes("nextjs.org") ||
    host.includes("ai.google.dev")
  ) {
    return { sourceKind: "primary", credibilityScore: 85 };
  }
  return { sourceKind: "web", credibilityScore: 65 };
}

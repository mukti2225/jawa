import { frameUntrustedData } from "@/core/ai/agent-safety";
import { checkAtomicSearchBudget } from "@/core/ai/budget-manager";
import { getSearchModelConfig } from "@/core/ai/provider";
import { finalizeAiUsageReservation } from "@/core/ai/usage";
import {
  buildPublicSafeSearchQuery,
  classifySearchIntent,
  evaluateSourceCredibility,
  hasVerifiedCitationEvidence,
} from "@/core/research/pure";
import {
  SearchProviderError,
  fetchRssFeedEntries,
  isGeminiSearchGroundingEnabled,
  readPublicWebPage,
  searchWithGeminiGrounding,
} from "@/core/research/providers";
import type {
  ResearchCitation,
  ResearchFinding,
  ResearchMode,
  ResearchReport,
  RetrievedWebContent,
  SearchPreferenceMode,
} from "@/core/research/types";

interface CachedResearchEntry {
  createdAt: number;
  report: ResearchReport;
}

const RESEARCH_CACHE_TTL_MS = 15 * 60 * 1000;
const researchCache = new Map<string, CachedResearchEntry>();

export function invalidateOwnerResearchCache(ownerId: string): void {
  for (const key of researchCache.keys()) {
    if (key.startsWith(`${ownerId}:`)) {
      researchCache.delete(key);
    }
  }
}

export async function runResearchPipeline(input: {
  ownerId: string;
  prompt: string;
  model?: string;
  globalDailyLimit?: number;
  searchPreference?: SearchPreferenceMode;
  rssFeedUrls?: string[];
  allowGroundingSearch?: boolean;
}): Promise<ResearchReport> {
  const intent = classifySearchIntent({
    prompt: input.prompt,
    preference: input.searchPreference,
  });

  if (!intent.shouldSearch) {
    return {
      objective: input.prompt,
      mode: intent.researchMode,
      status: "completed",
      directAnswer: "",
      findings: [],
      citations: [],
      limitations: [],
      aiCallsUsed: 0,
      searchRequestsUsed: 0,
      urlFetchesUsed: 0,
      rssRequestsUsed: 0,
      usedCache: false,
    };
  }

  const cacheKey = `${input.ownerId}:${intent.researchMode}:${input.prompt.trim().toLowerCase().slice(0, 120)}`;
  const cached = researchCache.get(cacheKey);
  if (cached && Date.now() - cached.createdAt < RESEARCH_CACHE_TTL_MS) {
    return {
      ...cached.report,
      usedCache: true,
      limitations: [
        ...cached.report.limitations,
        `Menggunakan cache riset (diambil pada ${cached.report.citations[0]?.retrievedAt ?? "sesi sebelumnya"}).`,
      ],
    };
  }

  const searchCfg = getSearchModelConfig();
  const citations: ResearchCitation[] = [];
  const findings: ResearchFinding[] = [];
  const limitations: string[] = [];
  const retrievedPages: RetrievedWebContent[] = [];

  let aiCallsUsed = 0;
  let searchRequestsUsed = 0;
  let urlFetchesUsed = 0;
  let rssRequestsUsed = 0;
  let hasNoArchiveDirective = false;

  // 1. Read explicit public URLs via SSRF-hardened PublicWebReader (Neon-metered)
  const maxUrls = intent.researchMode === "deep" ? 3 : 2;
  for (const url of intent.explicitUrls.slice(0, maxUrls)) {
    const budget = await checkAtomicSearchBudget({
      ownerId: input.ownerId,
      kind: "url_fetch",
      allowPaid: searchCfg.allowPaid,
    });
    if (!budget.allowed) {
      limitations.push(budget.reason ?? "Batas harian pembacaan URL tercapai.");
      break;
    }

    try {
      const page = await readPublicWebPage(url);
      urlFetchesUsed += page.requestsMade;
      await finalizeAiUsageReservation({
        reservationId: budget.reservationId,
        status: "ok",
        requestCount: page.requestsMade,
      });

      if (page.robotsDirectives.noarchive) {
        hasNoArchiveDirective = true;
      }

      retrievedPages.push(page);
      const sourceId = `url-${citations.length + 1}`;
      const cred = evaluateSourceCredibility(page.url);
      if (
        hasVerifiedCitationEvidence({
          url: page.url,
          title: page.title,
          retrievedAt: page.retrievedAt,
          evidenceText: page.mainText,
        })
      ) {
        citations.push({
          sourceId,
          title: page.title,
          url: page.url,
          domain: page.domain,
          publishedAt: page.publishedAt,
          retrievedAt: page.retrievedAt,
          providerId: "public_web_reader",
          readFullPage: true,
        });
        findings.push({
          title: `${page.title} (${cred.sourceKind})`,
          summary: frameUntrustedData(page.domain, page.mainText.slice(0, 500)),
          supportingSourceIds: [sourceId],
        });
      }
    } catch (err) {
      await finalizeAiUsageReservation({
        reservationId: budget.reservationId,
        status: "error",
        errorMessage: err instanceof Error ? err.message.slice(0, 120) : "error",
      });
      limitations.push(
        `URL ${url} tidak dapat dibaca: ${err instanceof Error ? err.message : "gagal diakses"}.`
      );
    }
  }

  // 2. Check subscribed RSS feeds if provided (Neon-metered)
  if (input.rssFeedUrls && input.rssFeedUrls.length > 0) {
    for (const feedUrl of input.rssFeedUrls.slice(0, 3)) {
      const budget = await checkAtomicSearchBudget({
        ownerId: input.ownerId,
        kind: "rss_fetch",
        allowPaid: searchCfg.allowPaid,
      });
      if (!budget.allowed) {
        limitations.push(budget.reason ?? "Batas harian RSS feed tercapai.");
        break;
      }

      try {
        const { entries, requestsMade } = await fetchRssFeedEntries(feedUrl);
        rssRequestsUsed += requestsMade;
        await finalizeAiUsageReservation({
          reservationId: budget.reservationId,
          status: "ok",
          requestCount: requestsMade,
        });

        for (const entry of entries.slice(0, 3)) {
          const sourceId = `rss-${citations.length + 1}`;
          const retrievedAt = new Date().toISOString();
          if (
            hasVerifiedCitationEvidence({
              url: entry.url,
              title: entry.title,
              retrievedAt,
              evidenceText: entry.summary || entry.feedTitle,
            })
          ) {
            citations.push({
              sourceId,
              title: entry.title,
              url: entry.url,
              domain: entry.domain,
              publishedAt: entry.publishedAt,
              retrievedAt,
              providerId: "rss",
              readFullPage: false,
            });
            findings.push({
              title: entry.title,
              summary: entry.summary || entry.feedTitle,
              supportingSourceIds: [sourceId],
            });
          }
        }
      } catch (err) {
        await finalizeAiUsageReservation({
          reservationId: budget.reservationId,
          status: "error",
          errorMessage: err instanceof Error ? err.message.slice(0, 120) : "error",
        });
        limitations.push(
          `RSS ${feedUrl} gagal dimuat: ${err instanceof Error ? err.message : "galat"}.`
        );
      }
    }
  }

  // 3. Dual-model Gemini Search Grounding (AI_SEARCH_MODEL=gemini-2.5-flash-lite)
  let groundingText = "";
  if (intent.explicitUrls.length === 0 && (input.allowGroundingSearch ?? true)) {
    if (!isGeminiSearchGroundingEnabled()) {
      if (citations.length === 0) {
        limitations.push(
          `Pencarian internet umum (${searchCfg.searchModel}) belum diaktifkan (GEMINI_SEARCH_GROUNDING_ENABLED=false). Tempelkan URL publik langsung atau gunakan RSS feed.`
        );
      }
    } else {
      const budget = await checkAtomicSearchBudget({
        ownerId: input.ownerId,
        kind: "web_search",
        allowPaid: searchCfg.allowPaid,
        globalDailyLimit: input.globalDailyLimit,
        provider: "gemini",
        model: searchCfg.searchModel,
      });

      if (!budget.allowed) {
        limitations.push(budget.reason ?? "Kuota pencarian web habis.");
      } else {
        try {
          const safeQuery = buildPublicSafeSearchQuery({
            prompt: input.prompt,
            language: intent.language === "en" ? "en" : "id",
          });
          const grounded = await searchWithGeminiGrounding({
            query: safeQuery,
            model: searchCfg.searchModel,
          });
          searchRequestsUsed += grounded.searchQueriesCount;
          aiCallsUsed += 1;

          await finalizeAiUsageReservation({
            reservationId: budget.reservationId,
            totalTokens: grounded.tokensUsed,
            requestCount: 1,
            status: grounded.hasVerifiedGrounding ? "ok" : "error",
            errorMessage: grounded.hasVerifiedGrounding
              ? null
              : "No grounding chunks returned",
          });

          if (grounded.hasVerifiedGrounding) {
            groundingText = grounded.summaryText;
            for (const item of grounded.results) {
              const sourceId = `web-${citations.length + 1}`;
              citations.push({
                sourceId,
                title: item.title,
                url: item.url,
                domain: item.domain,
                publishedAt: item.publishedAt ?? null,
                retrievedAt: item.retrievedAt,
                providerId: "gemini_grounding",
                readFullPage: false,
              });
            }
          } else {
            limitations.push(
              "Model tidak mengembalikan sumber web terverifikasi (grounding chunks kosong), sehingga hasil tidak diklaim sebagai pencarian web."
            );
          }
        } catch (err) {
          const usageStatus =
            err instanceof SearchProviderError ? err.usageStatus : "error";
          await finalizeAiUsageReservation({
            reservationId: budget.reservationId,
            status: usageStatus,
            errorMessage: err instanceof Error ? err.message.slice(0, 120) : "error",
          });
          limitations.push(
            err instanceof Error
              ? err.message
              : `Pencarian ${searchCfg.searchModel} gagal: galat penyedia.`
          );
        }
      }
    }
  }

  const mode: ResearchMode = intent.researchMode;
  const status =
    citations.length === 0 && !groundingText
      ? "provider_unavailable"
      : limitations.length > 0
        ? "partial"
        : "completed";

  const directAnswer =
    groundingText ||
    (retrievedPages.length > 0
      ? `Berhasil membaca ${retrievedPages.length} halaman publik: ${retrievedPages.map((p) => p.title).join(", ")}.`
      : citations.length > 0
        ? `Ditemukan ${citations.length} entri dari sumber RSS terverifikasi.`
        : "Pencarian internet umum belum tersedia saat ini.");

  const report: ResearchReport = {
    objective: input.prompt,
    mode,
    status,
    directAnswer,
    findings,
    citations,
    limitations,
    aiCallsUsed,
    searchRequestsUsed,
    urlFetchesUsed,
    rssRequestsUsed,
    usedCache: false,
  };

  if ((citations.length > 0 || groundingText) && !hasNoArchiveDirective) {
    researchCache.set(cacheKey, { createdAt: Date.now(), report });
  }

  return report;
}

/**
 * Phase 11B Research Adapter: connects Research Agent to Phase 11A capabilities
 * (PublicWebReader, RSSProvider, ResearchCache) while preserving
 * GEMINI_SEARCH_GROUNDING_ENABLED=false and WEB_SEARCH_ALLOW_PAID=false.
 */
export interface WebSearchResultItem {
  title: string;
  url: string;
  snippet: string;
  retrievedAt: string;
}

export interface WebSearchAdapter {
  readonly enabled: boolean;
  readonly providerName: string;
  search(query: string, limit?: number): Promise<WebSearchResultItem[]>;
}

export class Phase11ResearchAdapter implements WebSearchAdapter {
  get enabled(): boolean {
    return (
      process.env.GEMINI_SEARCH_GROUNDING_ENABLED?.trim().toLowerCase() === "true" &&
      Boolean(
        process.env.GEMINI_API_KEY?.trim() ||
          process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()
      )
    );
  }

  get providerName(): string {
    return this.enabled
      ? "gemini_grounding_and_public_readers"
      : "public_web_reader_and_rss";
  }

  async search(query: string, limit = 5): Promise<WebSearchResultItem[]> {
    const hasExplicitUrl = /https?:\/\/\S+/i.test(query);
    if (!this.enabled && !hasExplicitUrl) {
      return [];
    }
    const { runResearchPipeline } = await import("../research/engine.ts");
    const report = await runResearchPipeline({
      ownerId: "system_adapter",
      prompt: query,
      searchPreference: "auto",
      allowGroundingSearch: this.enabled,
    });
    return report.citations.slice(0, limit).map((c) => ({
      title: c.title,
      url: c.url,
      snippet:
        report.findings.find((f) => f.supportingSourceIds.includes(c.sourceId))
          ?.summary ?? "",
      retrievedAt: c.retrievedAt,
    }));
  }

  async readUrl(url: string) {
    const { readPublicWebPage } = await import("../research/providers.ts");
    return readPublicWebPage(url);
  }

  async readRss(feedUrl: string) {
    const { fetchRssFeedEntries } = await import("../research/providers.ts");
    return fetchRssFeedEntries(feedUrl);
  }
}

export const defaultWebSearchAdapter: WebSearchAdapter =
  new Phase11ResearchAdapter();

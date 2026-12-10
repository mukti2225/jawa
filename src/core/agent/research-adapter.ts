/**
 * Interface adapter for future Web Search integration in Research Agent.
 * Disabled by default in Phase 08B (free-first, no paid search or internet access).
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

export class DisabledWebSearchAdapter implements WebSearchAdapter {
  readonly enabled = false;
  readonly providerName = "none";

  async search(): Promise<WebSearchResultItem[]> {
    return [];
  }
}

export const defaultWebSearchAdapter: WebSearchAdapter =
  new DisabledWebSearchAdapter();

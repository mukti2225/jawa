/**
 * Phase 11A — Web Search & Research Intelligence Types.
 * Pure type definitions with zero DB or `@/` imports.
 */

export type SearchPreferenceMode = "auto" | "on" | "off";
export type ResearchMode = "quick" | "deep" | "scheduled";

export type SearchProviderId =
  | "gemini_grounding"
  | "rss"
  | "public_web_reader"
  | "research_cache"
  | "disabled";

export interface SearchProviderCapability {
  id: SearchProviderId;
  label: string;
  enabled: boolean;
  supportsGeneralWebSearch: boolean;
  supportsUrlReading: boolean;
  supportsRss: boolean;
  costTier: "free_rp0" | "free_quota_then_paid";
  privacyNote: string;
  limitationNote?: string;
}

export interface ResearchObjective {
  rawPrompt: string;
  topic: string;
  mode: ResearchMode;
  language: "id" | "en" | "both";
  explicitUrls: string[];
  projectScope?: string | null;
}

export interface SearchQuery {
  query: string;
  language: "id" | "en";
  domainFilter?: string;
  freshnessDays?: number;
}

export interface SourceMetadata {
  sourceId: string;
  title: string;
  url: string;
  domain: string;
  author?: string | null;
  publishedAt?: string | null;
  updatedAt?: string | null;
  retrievedAt: string;
  sourceKind: "official_docs" | "primary" | "news" | "rss" | "web" | "cache";
  credibilityScore: number;
  providerId: SearchProviderId;
}

export interface SearchResultItem {
  title: string;
  url: string;
  domain: string;
  snippet: string;
  publishedAt?: string | null;
  retrievedAt: string;
  providerId: SearchProviderId;
}

export interface RobotsDirectives {
  noindex: boolean;
  nofollow: boolean;
  noarchive: boolean;
}

export interface RetrievedWebContent {
  url: string;
  canonicalUrl: string;
  domain: string;
  title: string;
  mainText: string;
  author: string | null;
  publishedAt: string | null;
  updatedAt: string | null;
  retrievedAt: string;
  robotsDirectives: RobotsDirectives;
  truncated: boolean;
}

export interface ResearchEvidence {
  sourceId: string;
  claim: string;
  excerpt: string;
  verificationStatus: "verified_source" | "reported_by_source" | "snippet_only";
}

export interface ResearchFinding {
  title: string;
  summary: string;
  supportingSourceIds: string[];
  hasConflict?: boolean;
  conflictNote?: string;
}

export interface ResearchCitation {
  sourceId: string;
  title: string;
  url: string;
  domain: string;
  publishedAt: string | null;
  retrievedAt: string;
  providerId: SearchProviderId;
  readFullPage: boolean;
}

export interface ResearchReport {
  objective: string;
  mode: ResearchMode;
  status: "completed" | "partial" | "provider_unavailable" | "blocked";
  directAnswer: string;
  findings: ResearchFinding[];
  citations: ResearchCitation[];
  limitations: string[];
  aiCallsUsed: number;
  searchRequestsUsed: number;
  urlFetchesUsed: number;
  rssRequestsUsed: number;
  usedCache: boolean;
}

export interface SearchProvider {
  readonly capability: SearchProviderCapability;
  search(query: SearchQuery, limit?: number): Promise<SearchResultItem[]>;
}

export interface RssFeedEntry {
  id: string;
  title: string;
  url: string;
  domain: string;
  summary: string;
  publishedAt: string | null;
  feedTitle: string;
  category: string;
}

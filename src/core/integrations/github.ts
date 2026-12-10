const GITHUB_API_BASE = "https://api.github.com";

export interface GitHubConnectionInfo {
  login: string;
  name: string | null;
  avatarUrl: string;
  scopes: string[];
  configuredUsername: string | null;
}

export interface GitHubRepoSummary {
  fullName: string;
  name: string;
  isPrivate: boolean;
  defaultBranch: string;
  openIssuesCount: number;
  pushedAt: string;
  htmlUrl: string;
}

export interface GitHubCommitItem {
  sha: string;
  message: string;
  author: string;
  occurredAt: string;
  htmlUrl: string;
}

export interface GitHubIssueItem {
  number: number;
  title: string;
  state: string;
  author: string;
  occurredAt: string;
  htmlUrl: string;
}

export interface GitHubPullRequestItem {
  number: number;
  title: string;
  state: string;
  draft: boolean;
  mergedAt: string | null;
  author: string;
  occurredAt: string;
  htmlUrl: string;
}

function getGitHubToken(): string {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    throw new Error("GITHUB_TOKEN is not configured on the server.");
  }
  return token;
}

export function isGitHubConfigured(): boolean {
  return Boolean(process.env.GITHUB_TOKEN?.trim());
}

export function isValidRepoFullName(value: string): boolean {
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value);
}

async function githubGet<T>(path: string): Promise<{ data: T; headers: Headers }> {
  const token = getGitHubToken();
  const response = await fetch(`${GITHUB_API_BASE}${path}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "JARVIS-Personal-Intelligence",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("GitHub token is invalid or expired.");
    }
    if (response.status === 403 || response.status === 429) {
      throw new Error("GitHub API rate limit or permission restriction reached.");
    }
    if (response.status === 404) {
      throw new Error("GitHub repository or resource was not found.");
    }
    throw new Error(`GitHub API error (HTTP ${response.status}).`);
  }

  const data = (await response.json()) as T;
  return { data, headers: response.headers };
}

export async function verifyGitHubConnection(): Promise<GitHubConnectionInfo> {
  const { data, headers } = await githubGet<{
    login: string;
    name: string | null;
    avatar_url: string;
  }>("/user");

  const rawScopes = headers.get("x-oauth-scopes") ?? "";
  const scopes = rawScopes
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    login: data.login,
    name: data.name,
    avatarUrl: data.avatar_url,
    scopes: scopes.length > 0 ? scopes : ["fine-grained-read-only"],
    configuredUsername: process.env.GITHUB_USERNAME?.trim() || null,
  };
}

export async function listAccessibleRepositories(
  limitCount = 25
): Promise<GitHubRepoSummary[]> {
  const perPage = Math.min(Math.max(limitCount, 1), 50);
  const { data } = await githubGet<
    {
      full_name: string;
      name: string;
      private: boolean;
      default_branch: string;
      open_issues_count: number;
      pushed_at: string;
      html_url: string;
    }[]
  >(`/user/repos?sort=updated&per_page=${perPage}&affiliation=owner,collaborator`);

  return data.map((repo) => ({
    fullName: repo.full_name,
    name: repo.name,
    isPrivate: repo.private,
    defaultBranch: repo.default_branch,
    openIssuesCount: repo.open_issues_count,
    pushedAt: repo.pushed_at,
    htmlUrl: repo.html_url,
  }));
}

export async function fetchRepoCommits(
  repoFullName: string,
  perPage = 5
): Promise<GitHubCommitItem[]> {
  if (!isValidRepoFullName(repoFullName)) {
    throw new Error("Invalid repository name.");
  }

  const { data } = await githubGet<
    {
      sha: string;
      html_url: string;
      commit: {
        message: string;
        author: { name?: string; date?: string } | null;
      };
      author: { login?: string } | null;
    }[]
  >(`/repos/${repoFullName}/commits?per_page=${perPage}`);

  return data.map((item) => ({
    sha: item.sha,
    message: item.commit.message.split("\n")[0]?.slice(0, 160) || "Commit",
    author:
      item.author?.login || item.commit.author?.name || "Unknown author",
    occurredAt: item.commit.author?.date || new Date().toISOString(),
    htmlUrl: item.html_url,
  }));
}

export async function fetchRepoOpenIssues(
  repoFullName: string,
  perPage = 5
): Promise<GitHubIssueItem[]> {
  if (!isValidRepoFullName(repoFullName)) {
    throw new Error("Invalid repository name.");
  }

  const { data } = await githubGet<
    {
      number: number;
      title: string;
      state: string;
      html_url: string;
      updated_at: string;
      user: { login?: string } | null;
      pull_request?: unknown;
    }[]
  >(`/repos/${repoFullName}/issues?state=open&sort=updated&per_page=${perPage * 2}`);

  // GitHub's /issues endpoint includes PRs; filter them out to keep issues distinct
  return data
    .filter((item) => !item.pull_request)
    .slice(0, perPage)
    .map((item) => ({
      number: item.number,
      title: item.title.slice(0, 160),
      state: item.state,
      author: item.user?.login || "Unknown",
      occurredAt: item.updated_at,
      htmlUrl: item.html_url,
    }));
}

export async function fetchRepoPullRequests(
  repoFullName: string,
  perPage = 5
): Promise<GitHubPullRequestItem[]> {
  if (!isValidRepoFullName(repoFullName)) {
    throw new Error("Invalid repository name.");
  }

  const { data } = await githubGet<
    {
      number: number;
      title: string;
      state: string;
      draft?: boolean;
      merged_at: string | null;
      updated_at: string;
      html_url: string;
      user: { login?: string } | null;
    }[]
  >(`/repos/${repoFullName}/pulls?state=all&sort=updated&per_page=${perPage}`);

  return data.map((pr) => ({
    number: pr.number,
    title: pr.title.slice(0, 160),
    state: pr.merged_at ? "merged" : pr.state,
    draft: Boolean(pr.draft),
    mergedAt: pr.merged_at,
    author: pr.user?.login || "Unknown",
    occurredAt: pr.updated_at,
    htmlUrl: pr.html_url,
  }));
}

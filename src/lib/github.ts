export interface GitHubRepositoryCoordinates {
  owner: string;
  repository: string;
}

export interface GitHubForkSummary {
  owner: string;
  repository: string;
}

export interface GitHubRepositoryMetadata {
  owner: string;
  repository: string;
  fullName: string;
  stars: number;
  forksCount: number;
}

const GITHUB_API_BASE = "https://api.github.com";
const CACHE_MS = 60 * 60 * 1000;
const MAX_FORKS_TO_SHOW = 5;
const MAX_CACHED_RESPONSES = 256;
const responseCache = new Map<
  string,
  { expiresAt: number; value: unknown }
>();
const inFlightRequests = new Map<string, Promise<unknown>>();

export function getGitHubRepositoryCoordinates(
  repositoryUrl: string | null,
): GitHubRepositoryCoordinates | null {
  if (!repositoryUrl) return null;

  try {
    const url = new URL(repositoryUrl);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      !["github.com", "www.github.com"].includes(url.hostname) ||
      url.port ||
      url.username ||
      url.password
    ) {
      return null;
    }

    const [encodedOwner, encodedRepository] = url.pathname
      .split("/")
      .filter(Boolean);
    if (!encodedOwner || !encodedRepository) return null;

    const owner = decodeURIComponent(encodedOwner);
    const repository = decodeURIComponent(encodedRepository).replace(/\.git$/i, "");
    if (
      !/^[A-Za-z0-9-]+$/.test(owner) ||
      !/^[A-Za-z0-9_.-]+$/.test(repository)
    ) {
      return null;
    }

    return { owner, repository };
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function parseRepositoryStats(value: unknown) {
  if (
    !isRecord(value) ||
    typeof value.full_name !== "string" ||
    !isNonNegativeInteger(value.stargazers_count) ||
    !isNonNegativeInteger(value.forks_count)
  ) {
    return null;
  }

  return {
    fullName: value.full_name,
    stars: value.stargazers_count,
    forksCount: value.forks_count,
  };
}

async function getCachedJson(url: string): Promise<unknown> {
  const cached = responseCache.get(url);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const pendingRequest = inFlightRequests.get(url);
  if (pendingRequest) return pendingRequest;

  const request = fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  }).then(async (response) => {
    if (!response.ok) {
      throw new Error(`GitHub API request failed with status ${response.status}`);
    }

    return response.json();
  });

  inFlightRequests.set(url, request);
  try {
    const value = await request;
    for (const [cacheKey, entry] of responseCache) {
      if (entry.expiresAt <= Date.now()) responseCache.delete(cacheKey);
    }
    if (responseCache.size >= MAX_CACHED_RESPONSES) {
      const oldestKey = responseCache.keys().next().value;
      if (oldestKey) responseCache.delete(oldestKey);
    }
    responseCache.set(url, { value, expiresAt: Date.now() + CACHE_MS });
    return value;
  } finally {
    inFlightRequests.delete(url);
  }
}

function parseForks(value: unknown): GitHubForkSummary[] {
  if (!Array.isArray(value)) {
    throw new Error("GitHub returned invalid fork data");
  }

  return value.flatMap((fork): GitHubForkSummary[] => {
    if (
      !isRecord(fork) ||
      !isRecord(fork.owner) ||
      typeof fork.owner.login !== "string" ||
      typeof fork.name !== "string"
    ) {
      return [];
    }

    return [{ owner: fork.owner.login, repository: fork.name }];
  });
}

function getRepositoryPath(coordinates: GitHubRepositoryCoordinates) {
  return `${encodeURIComponent(coordinates.owner)}/${encodeURIComponent(coordinates.repository)}`;
}

export async function getGitHubRepositoryMetadata(
  repositoryUrl: string | null,
): Promise<GitHubRepositoryMetadata | null> {
  const coordinates = getGitHubRepositoryCoordinates(repositoryUrl);
  if (!coordinates) return null;

  const repository = parseRepositoryStats(
    await getCachedJson(`${GITHUB_API_BASE}/repos/${getRepositoryPath(coordinates)}`),
  );
  if (!repository) {
    throw new Error("GitHub returned invalid repository data");
  }

  return { ...coordinates, ...repository };
}

export async function getGitHubRepositoryForks(
  coordinates: GitHubRepositoryCoordinates,
): Promise<GitHubForkSummary[]> {
  const query = `per_page=${MAX_FORKS_TO_SHOW}&sort=newest`;
  const response = await getCachedJson(
    `${GITHUB_API_BASE}/repos/${getRepositoryPath(coordinates)}/forks?${query}`,
  );
  return parseForks(response);
}

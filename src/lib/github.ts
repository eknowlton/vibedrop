export interface GitHubRepositoryCoordinates {
  owner: string;
  repository: string;
}

export interface GitHubForkSummary {
  owner: string;
  repository: string;
}

export type GitHubRepositoryStats =
  | {
      status: "available";
      owner: string;
      repository: string;
      fullName: string;
      stars: number;
      forksCount: number;
      forks: GitHubForkSummary[] | null;
    }
  | { status: "unavailable" }
  | null;

const GITHUB_API_BASE = "https://api.github.com";
const CACHE_SECONDS = 60 * 60;
const MAX_FORKS_TO_SHOW = 5;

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

function parseForks(value: unknown): GitHubForkSummary[] | null {
  if (!Array.isArray(value)) return null;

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

export async function getGitHubRepositoryStats(
  repositoryUrl: string | null,
): Promise<GitHubRepositoryStats> {
  const coordinates = getGitHubRepositoryCoordinates(repositoryUrl);
  if (!coordinates) return null;

  const repositoryPath = `${encodeURIComponent(coordinates.owner)}/${encodeURIComponent(coordinates.repository)}`;
  const requestOptions = {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    next: { revalidate: CACHE_SECONDS },
    signal: AbortSignal.timeout(5_000),
  };

  try {
    const [repositoryResponse, forksResponse] = await Promise.all([
      fetch(`${GITHUB_API_BASE}/repos/${repositoryPath}`, requestOptions),
      fetch(
        `${GITHUB_API_BASE}/repos/${repositoryPath}/forks?per_page=${MAX_FORKS_TO_SHOW}&sort=newest`,
        requestOptions,
      ),
    ]);

    if (!repositoryResponse.ok) {
      console.error(
        `GitHub repository lookup failed (${repositoryResponse.status}) for ${repositoryPath}`,
      );
      return { status: "unavailable" };
    }

    const repository = parseRepositoryStats(await repositoryResponse.json());
    if (!repository) {
      console.error(`GitHub returned invalid repository data for ${repositoryPath}`);
      return { status: "unavailable" };
    }

    let forks: GitHubForkSummary[] | null = null;
    if (forksResponse.ok) {
      forks = parseForks(await forksResponse.json());
      if (!forks) {
        console.error(`GitHub returned invalid fork data for ${repositoryPath}`);
      }
    } else {
      console.error(
        `GitHub fork lookup failed (${forksResponse.status}) for ${repositoryPath}`,
      );
    }

    return {
      status: "available",
      owner: coordinates.owner,
      repository: coordinates.repository,
      ...repository,
      forks,
    };
  } catch (error) {
    console.error(`GitHub stats request failed for ${repositoryPath}:`, error);
    return { status: "unavailable" };
  }
}

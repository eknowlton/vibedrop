import { ExternalLink, GitFork, Star } from "lucide-react";
import type { GitHubRepositoryStats as GitHubRepositoryStatsData } from "@/lib/github";

function githubRepositoryUrl(owner: string, repository: string) {
  return `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`;
}

export function GitHubRepositoryStats({
  stats,
}: {
  stats: GitHubRepositoryStatsData;
}) {
  if (!stats) return null;

  if (stats.status === "unavailable") {
    return (
      <p className="rounded-xl border border-zinc-800 bg-zinc-900/40 px-4 py-3 text-sm text-zinc-400">
        GitHub repository stats are temporarily unavailable.
      </p>
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="min-w-0 truncate text-sm font-bold text-white">
          GitHub: {stats.fullName}
        </h2>
        <div className="flex items-center gap-4 text-sm text-zinc-300">
          <span className="inline-flex items-center gap-1.5">
            <Star className="h-4 w-4 text-amber-300" />
            {stats.stars.toLocaleString()} stars
          </span>
          <span className="inline-flex items-center gap-1.5">
            <GitFork className="h-4 w-4 text-violet-300" />
            {stats.forksCount.toLocaleString()} forks
          </span>
        </div>
      </div>

      <div className="space-y-2 border-t border-zinc-800 pt-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
          Recent forks
        </h3>
        {stats.forks === null ? (
          <p className="text-sm text-zinc-500">Fork list is temporarily unavailable.</p>
        ) : stats.forks.length === 0 ? (
          <p className="text-sm text-zinc-500">No public forks yet.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {stats.forks.map((fork) => (
              <li key={`${fork.owner}/${fork.repository}`}>
                <a
                  href={githubRepositoryUrl(fork.owner, fork.repository)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-500 hover:text-white"
                >
                  {fork.owner}/{fork.repository}
                  <ExternalLink className="h-3 w-3" />
                </a>
              </li>
            ))}
          </ul>
        )}
        <a
          href={`${githubRepositoryUrl(stats.owner, stats.repository)}/forks`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs font-semibold text-violet-300 transition hover:text-violet-200"
        >
          View all forks on GitHub
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </section>
  );
}

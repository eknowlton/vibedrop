"use client";

import { ExternalLink, GitFork, Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  getGitHubRepositoryCoordinates,
  getGitHubRepositoryForks,
  getGitHubRepositoryMetadata,
  type GitHubForkSummary,
  type GitHubRepositoryMetadata,
} from "@/lib/github";

function githubRepositoryUrl(owner: string, repository: string) {
  return `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`;
}

export function GitHubRepositoryStats({
  repoUrl,
  compact = false,
}: {
  repoUrl: string | null;
  compact?: boolean;
}) {
  const coordinates = getGitHubRepositoryCoordinates(repoUrl);
  const [metadata, setMetadata] = useState<GitHubRepositoryMetadata | null>(null);
  const [forks, setForks] = useState<GitHubForkSummary[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [forksUnavailable, setForksUnavailable] = useState(false);
  const [shouldLoad, setShouldLoad] = useState(!compact);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!compact) {
      setShouldLoad(true);
      return;
    }

    const element = containerRef.current;
    if (!element) return;

    setShouldLoad(false);
    if (!("IntersectionObserver" in window)) {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [compact, repoUrl]);

  useEffect(() => {
    const repositoryCoordinates = getGitHubRepositoryCoordinates(repoUrl);
    if (!repositoryCoordinates || !shouldLoad) return;

    let active = true;
    setMetadata(null);
    setForks(null);
    setUnavailable(false);
    setForksUnavailable(false);

    getGitHubRepositoryMetadata(repoUrl)
      .then((result) => {
        if (!active || !result) return;
        setMetadata(result);
        if (compact) return;

        getGitHubRepositoryForks(repositoryCoordinates)
          .then((resultForks) => {
            if (active) setForks(resultForks);
          })
          .catch((error: unknown) => {
            console.error("Could not load GitHub forks:", error);
            if (active) setForksUnavailable(true);
          });
      })
      .catch((error: unknown) => {
        console.error("Could not load GitHub repository stats:", error);
        if (active) setUnavailable(true);
      });

    return () => {
      active = false;
    };
  }, [compact, repoUrl, shouldLoad]);

  if (!coordinates) return null;

  if (compact) {
    return (
      <div
        ref={containerRef}
        className="inline-flex flex-wrap items-center gap-3 text-xs text-zinc-400"
        aria-live="polite"
      >
        {metadata ? (
          <>
            <span className="inline-flex items-center gap-1">
              <Star className="h-3.5 w-3.5 text-amber-300" />
              {metadata.stars.toLocaleString()} stars
            </span>
            <span className="inline-flex items-center gap-1">
              <GitFork className="h-3.5 w-3.5 text-violet-300" />
              {metadata.forksCount.toLocaleString()} forks
            </span>
          </>
        ) : (
          <span>
            {unavailable
              ? "GitHub stats unavailable"
              : shouldLoad
                ? "Loading GitHub stats…"
                : "GitHub stats"}
          </span>
        )}
      </div>
    );
  }

  if (!metadata) {
    return (
      <p className="rounded-xl border border-zinc-800 bg-zinc-900/40 px-4 py-3 text-sm text-zinc-400">
        {unavailable
          ? "GitHub repository stats are temporarily unavailable."
          : "Loading GitHub repository stats…"}
      </p>
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="min-w-0 truncate text-sm font-bold text-white">
          GitHub: {metadata.fullName}
        </h2>
        <div className="flex items-center gap-4 text-sm text-zinc-300">
          <span className="inline-flex items-center gap-1.5">
            <Star className="h-4 w-4 text-amber-300" />
            {metadata.stars.toLocaleString()} stars
          </span>
          <span className="inline-flex items-center gap-1.5">
            <GitFork className="h-4 w-4 text-violet-300" />
            {metadata.forksCount.toLocaleString()} forks
          </span>
        </div>
      </div>

      <div className="space-y-2 border-t border-zinc-800 pt-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
          Recent forks
        </h3>
        {forksUnavailable ? (
          <p className="text-sm text-zinc-500">Fork list is temporarily unavailable.</p>
        ) : forks === null ? (
          <p className="text-sm text-zinc-500">Loading public forks…</p>
        ) : forks.length === 0 ? (
          <p className="text-sm text-zinc-500">No public forks yet.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {forks.map((fork) => (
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
          href={`${githubRepositoryUrl(coordinates.owner, coordinates.repository)}/forks`}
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

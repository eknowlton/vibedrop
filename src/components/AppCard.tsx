import { ExternalLink, MinusCircle, PlusCircle, Sparkles } from "lucide-react";
import Link from "next/link";
import { GitHubRepositoryStats } from "@/components/GitHubRepositoryStats";
import { formatRelativeTime } from "@/lib/constants";
import type { AppListing } from "@/lib/types";
import { VibeToolChip } from "./TagBadge";
import { VoteControl } from "./VoteControl";

function getRankStyle(rank: number): string {
  if (rank === 1) return "border-amber-400/50 bg-amber-400/15 text-amber-300";
  if (rank === 2) return "border-zinc-300/40 bg-zinc-300/15 text-zinc-200";
  if (rank === 3) return "border-orange-400/40 bg-orange-400/15 text-orange-300";
  return "border-zinc-800 bg-zinc-950 text-zinc-400";
}

export function AppCard({ app, rank }: { app: AppListing; rank?: number }) {
  const previewSrc = app.screenshots[0] ?? null;

  return (
    <article className="group grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-4 transition hover:border-zinc-700 hover:bg-zinc-900/80 sm:flex sm:flex-row sm:items-stretch sm:gap-4 sm:p-5">
      <div className="contents sm:flex sm:flex-col sm:items-center sm:justify-start sm:gap-3">
        {typeof rank === "number" && (
          <span
            className={`hidden h-7 min-w-9 items-center justify-center rounded-lg border px-2 text-xs font-extrabold tabular-nums sm:inline-flex ${getRankStyle(rank)}`}
          >
            #{rank}
          </span>
        )}
        <div className="order-3 col-start-2 self-start justify-self-end sm:order-none">
          <VoteControl
            slug={app.slug}
            initialNetScore={app.netScore}
            initialUpvotes={app.upvotesCount}
            initialDownvotes={app.downvotesCount}
            initialUserVote={app.userVote}
            orientation="responsive"
          />
        </div>
      </div>

      {previewSrc ? (
        <Link
          href={`/apps/${app.slug}`}
          className="relative order-1 col-span-2 aspect-video w-full shrink-0 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 sm:order-none sm:w-56"
        >
          <img
            src={previewSrc}
            alt={`${app.title} preview`}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        </Link>
      ) : (
        <Link
          href={`/apps/${app.slug}`}
          className="order-1 col-span-2 flex aspect-video w-full shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-gradient-to-br from-zinc-900 to-zinc-950 text-zinc-600 sm:order-none sm:w-56"
        >
          <Sparkles className="h-8 w-8" />
        </Link>
      )}

      <div className="contents sm:flex sm:min-w-0 sm:flex-1 sm:flex-col sm:justify-between sm:gap-3">
        <div className="contents sm:block">
          <div className="order-2 col-start-1 flex min-w-0 flex-wrap items-center gap-2 self-center sm:order-none">
            {typeof rank === "number" && (
              <span
                className={`inline-flex h-6 min-w-8 items-center justify-center rounded-lg border px-1.5 text-xs font-extrabold tabular-nums sm:hidden ${getRankStyle(rank)}`}
              >
                #{rank}
              </span>
            )}
            <Link
              href={`/apps/${app.slug}`}
              className="min-w-0 break-words text-lg font-bold tracking-tight text-white transition hover:text-violet-300"
            >
              {app.title}
            </Link>
            <span className="inline-flex shrink-0 items-center rounded-lg border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[11px] font-semibold text-violet-300">
              {app.category}
            </span>
          </div>

          <div className="order-4 col-span-2 min-w-0 sm:order-none">
            <p className="line-clamp-2 break-words text-sm text-zinc-300 sm:mt-1">{app.tagline}</p>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {app.vibeTools.map((tool) => (
                <VibeToolChip key={tool} tool={tool} />
              ))}
            </div>

            {app.repoUrl && (
              <div className="mt-3">
                <GitHubRepositoryStats repoUrl={app.repoUrl} compact />
              </div>
            )}
          </div>
        </div>

        <div className="order-5 col-span-2 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/70 pt-3 text-xs text-zinc-400 sm:order-none">
          <div className="flex items-center gap-2">
            <Link
              href={`/u/${app.author.handle}`}
              className="flex items-center gap-1.5 font-medium text-zinc-300 transition hover:text-white"
            >
              {app.author.avatarUrl ? (
                <img
                  src={app.author.avatarUrl}
                  alt={app.author.name}
                  className="h-5 w-5 rounded-full bg-zinc-800 object-cover"
                />
              ) : null}
              <span>@{app.author.handle}</span>
            </Link>
            <span>•</span>
            <span>{formatRelativeTime(app.createdAt)}</span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/apps/${app.slug}#pros-cons`}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950/80 px-2.5 py-1.5 font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white"
              title="View top pros and cons"
            >
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <PlusCircle className="h-3.5 w-3.5" />
                <span>{app.prosCount}</span>
              </span>
              <span className="text-zinc-600">/</span>
              <span className="inline-flex items-center gap-1 text-rose-400">
                <MinusCircle className="h-3.5 w-3.5" />
                <span>{app.consCount}</span>
              </span>
            </Link>
            <a
              href={app.liveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/90 px-2.5 py-1.5 font-semibold text-zinc-100 transition hover:border-violet-500/50 hover:bg-violet-600/20 hover:text-white"
            >
              <span>Try App</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}

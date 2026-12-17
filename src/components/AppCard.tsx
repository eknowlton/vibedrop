import { ExternalLink, MinusCircle, PlusCircle, Sparkles } from "lucide-react";
import Link from "next/link";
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
    <article className="group flex flex-col gap-4 rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-4 transition hover:border-zinc-700 hover:bg-zinc-900/80 sm:flex-row sm:items-stretch sm:p-5">
      <div className="flex items-start justify-between gap-3 sm:flex-col sm:items-center sm:justify-start">
        {typeof rank === "number" && (
          <span
            className={`inline-flex h-7 min-w-9 items-center justify-center rounded-lg border px-2 text-xs font-extrabold tabular-nums ${getRankStyle(rank)}`}
          >
            #{rank}
          </span>
        )}
        <VoteControl
          slug={app.slug}
          initialNetScore={app.netScore}
          initialUpvotes={app.upvotesCount}
          initialDownvotes={app.downvotesCount}
          initialUserVote={app.userVote}
        />

        <span className="inline-flex items-center rounded-lg border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 text-xs font-medium text-violet-300 sm:hidden">
          {app.category}
        </span>
      </div>

      {previewSrc ? (
        <Link
          href={`/apps/${app.slug}`}
          className="relative aspect-video w-full shrink-0 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 sm:w-56"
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
          className="flex aspect-video w-full shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-gradient-to-br from-zinc-900 to-zinc-950 text-zinc-600 sm:w-56"
        >
          <Sparkles className="h-8 w-8" />
        </Link>
      )}

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/apps/${app.slug}`}
              className="text-lg font-bold tracking-tight text-white transition hover:text-violet-300"
            >
              {app.title}
            </Link>
            <span className="hidden items-center rounded-lg border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[11px] font-semibold text-violet-300 sm:inline-flex">
              {app.category}
            </span>
          </div>

          <p className="mt-1 line-clamp-2 text-sm text-zinc-300">{app.tagline}</p>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {app.vibeTools.map((tool) => (
              <VibeToolChip key={tool} tool={tool} />
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/70 pt-3 text-xs text-zinc-400">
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

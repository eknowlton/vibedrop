import { ArrowRight, Sparkles } from "lucide-react";
import Link from "next/link";
import { auth } from "@/auth";
import { FeedExplorer } from "@/components/FeedExplorer";
import {
  parseFeedSearchParams,
  type RawFeedSearchParams,
} from "@/lib/feedParams";
import { listAppsPaginated } from "@/lib/repository";

export const dynamic = "force-dynamic";

const FRONT_PAGE_LIMIT = 10;

export default async function HomePage(props: {
  searchParams: Promise<RawFeedSearchParams>;
}) {
  const session = await auth();
  const rawParams = await props.searchParams;
  const parsed = parseFeedSearchParams(rawParams, "hot");

  const result = await listAppsPaginated({
    ...parsed,
    page: 1,
    pageSize: FRONT_PAGE_LIMIT,
    viewerUserId: session?.user?.id ?? null,
  });

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl border border-zinc-800/90 bg-gradient-to-br from-zinc-900 via-zinc-950 to-violet-950/40 p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-2xl space-y-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs font-semibold text-violet-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Community Showcase for Vibe-Coded Builds</span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
              Show off what you vibed. Get real feedback.
            </h1>
            <p className="text-sm text-zinc-300 sm:text-base">
              Share your AI-built web apps, games, and weekend tools. Vote on the
              wildest builds, swap prompting notes, and rate the top pros &amp;
              cons.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <Link
              href="/top"
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-100 transition hover:border-zinc-500 hover:bg-zinc-800"
            >
              <span>Top Voted</span>
            </Link>
            <Link
              href="/submit"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-zinc-950 shadow-lg transition hover:bg-zinc-200"
            >
              <span>Share Your App</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <FeedExplorer
        initialApps={result.items}
        initialPagination={result.pagination}
        basePath="/"
        initialSort={parsed.sort}
        initialTimeframe={parsed.timeframe}
        initialCategory={parsed.category}
        initialTool={parsed.tool}
        initialSearch={parsed.search}
        paginate={false}
      />
    </div>
  );
}

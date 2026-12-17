import { Trophy } from "lucide-react";
import { auth } from "@/auth";
import { FeedExplorer } from "@/components/FeedExplorer";
import {
  parseFeedSearchParams,
  type RawFeedSearchParams,
} from "@/lib/feedParams";
import { listAppsPaginated } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function TopVotedPage(props: {
  searchParams: Promise<RawFeedSearchParams>;
}) {
  const session = await auth();
  const rawParams = await props.searchParams;
  const parsed = parseFeedSearchParams(rawParams, "top");

  const result = await listAppsPaginated({
    ...parsed,
    sort: "top",
    viewerUserId: session?.user?.id ?? null,
  });

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-zinc-800 bg-gradient-to-br from-amber-500/10 via-zinc-950 to-zinc-900 p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/15 text-amber-300">
            <Trophy className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Top Voted Vibe-Coded Apps
            </h1>
            <p className="text-sm text-zinc-400">
              Highest-rated community builds ranked by net upvotes across any
              time window.
            </p>
          </div>
        </div>
      </section>

      <FeedExplorer
        initialApps={result.items}
        initialPagination={result.pagination}
        basePath="/top"
        lockedSort="top"
        initialTimeframe={parsed.timeframe}
        initialCategory={parsed.category}
        initialTool={parsed.tool}
        initialSearch={parsed.search}
        showTimeframeFilter
        showRanks
      />
    </div>
  );
}

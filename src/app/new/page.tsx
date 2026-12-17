import { Clock } from "lucide-react";
import { auth } from "@/auth";
import { FeedExplorer } from "@/components/FeedExplorer";
import {
  parseFeedSearchParams,
  type RawFeedSearchParams,
} from "@/lib/feedParams";
import { listAppsPaginated } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function NewestPage(props: {
  searchParams: Promise<RawFeedSearchParams>;
}) {
  const session = await auth();
  const rawParams = await props.searchParams;
  const parsed = parseFeedSearchParams(rawParams, "new");

  const result = await listAppsPaginated({
    ...parsed,
    sort: "new",
    viewerUserId: session?.user?.id ?? null,
  });

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-zinc-800 bg-gradient-to-br from-sky-500/10 via-zinc-950 to-zinc-900 p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-sky-500/30 bg-sky-500/15 text-sky-300">
            <Clock className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Freshly Shipped Builds
            </h1>
            <p className="text-sm text-zinc-400">
              Every brand-new vibe-coded app straight from the community, newest
              first.
            </p>
          </div>
        </div>
      </section>

      <FeedExplorer
        initialApps={result.items}
        initialPagination={result.pagination}
        basePath="/new"
        lockedSort="new"
        initialCategory={parsed.category}
        initialTool={parsed.tool}
        initialSearch={parsed.search}
      />
    </div>
  );
}

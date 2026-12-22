import { ArrowLeft, Rocket, ThumbsUp } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { AppCard } from "@/components/AppCard";
import { Pagination } from "@/components/Pagination";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import {
  getMakerStats,
  getUserByHandle,
  listAppsPaginated,
} from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function MakerProfilePage(props: {
  params: Promise<{ handle: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { handle } = await props.params;
  const searchParams = await props.searchParams;
  const page = Math.max(1, Number.parseInt(searchParams.page ?? "1", 10) || 1);

  const session = await auth();
  const profile = await getUserByHandle(handle);

  if (!profile) {
    notFound();
  }

  const [appsResult, stats] = await Promise.all([
    listAppsPaginated({
      sort: "new",
      authorHandle: profile.handle,
      viewerUserId: session?.user?.id ?? null,
      page,
      pageSize: DEFAULT_PAGE_SIZE,
    }),
    getMakerStats(profile.id),
  ]);

  return (
    <div className="space-y-8">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-400 transition hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to feed</span>
      </Link>

      <section className="flex flex-col justify-between gap-6 rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 sm:flex-row sm:items-center sm:p-8">
        <div className="flex items-center gap-4">
          {profile.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={profile.name}
              className="h-14 w-14 shrink-0 rounded-2xl border border-zinc-700 bg-zinc-800 object-cover sm:h-16 sm:w-16"
            />
          ) : null}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="break-words text-xl font-extrabold text-white sm:text-2xl">
                {profile.name}
              </h1>
              <span className="rounded-md border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[11px] font-semibold uppercase text-zinc-300">
                {profile.provider}
              </span>
              {profile.role === "admin" && (
                <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold uppercase text-amber-300">
                  Admin
                </span>
              )}
            </div>
            <p className="text-sm text-zinc-400">@{profile.handle}</p>
            {profile.bio && (
              <p className="mt-2 max-w-xl text-sm text-zinc-300">
                {profile.bio}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:flex">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-center">
            <div className="flex items-center justify-center gap-1 text-lg font-bold text-white">
              <Rocket className="h-4 w-4 text-violet-400" />
              <span>{stats.totalApps}</span>
            </div>
            <div className="text-xs text-zinc-400">Apps Shipped</div>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-center">
            <div className="flex items-center justify-center gap-1 text-lg font-bold text-emerald-400">
              <ThumbsUp className="h-4 w-4" />
              <span>{stats.totalNetVotes}</span>
            </div>
            <div className="text-xs text-zinc-400">Net Votes</div>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-white">
          Builds by @{profile.handle}
        </h2>
        {appsResult.items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-8 text-center text-sm text-zinc-400">
            No apps shipped yet.
          </div>
        ) : (
          <>
            <div className="space-y-4">
              {appsResult.items.map((app) => (
                <AppCard key={app.id} app={app} />
              ))}
            </div>
            <Pagination
              pagination={appsResult.pagination}
              baseHref={`/u/${profile.handle}`}
              itemLabel="builds"
            />
          </>
        )}
      </section>
    </div>
  );
}

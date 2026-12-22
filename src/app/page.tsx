import type { Metadata } from "next";
import { ArrowRight, Sparkles } from "lucide-react";
import Link from "next/link";
import { auth } from "@/auth";
import { AuthActions } from "@/components/AuthActions";
import { FeedExplorer } from "@/components/FeedExplorer";
import {
  parseFeedSearchParams,
  type RawFeedSearchParams,
} from "@/lib/feedParams";
import { listAppsPaginated } from "@/lib/repository";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    absolute: SITE_TITLE,
  },
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: "/",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
};

export default async function HomePage(props: {
  searchParams: Promise<RawFeedSearchParams>;
}) {
  const session = await auth();
  const rawParams = await props.searchParams;
  const parsed = parseFeedSearchParams(rawParams, "hot");

  const result = await listAppsPaginated({
    ...parsed,
    viewerUserId: session?.user?.id ?? null,
  });

  return (
    <div className="space-y-6 sm:space-y-8">
      <section className="relative overflow-hidden rounded-3xl border border-zinc-800/90 bg-gradient-to-br from-zinc-900 via-zinc-950 to-violet-950/40 p-5 sm:p-8">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center md:gap-6">
          <div className="max-w-2xl space-y-2.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs font-semibold text-violet-300">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>VibeDrop — Community Showcase for Vibe-Coded Apps</span>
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

          <div className="flex w-full shrink-0 flex-wrap items-center gap-3 md:w-auto">
            <AuthActions />
            <Link
              href="/submit"
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-bold text-white shadow-lg shadow-violet-600/25 transition hover:bg-violet-500 sm:flex-initial"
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
      />
    </div>
  );
}

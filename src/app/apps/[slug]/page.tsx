import type { Metadata } from "next";
import { ArrowLeft, Code2, ExternalLink, Pencil, Sparkles } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { DeleteAppButton } from "@/components/DeleteAppButton";
import { GitHubRepositoryStats } from "@/components/GitHubRepositoryStats";
import { ProsConsSection } from "@/components/ProsConsSection";
import { ScreenshotGallery } from "@/components/ScreenshotGallery";
import { VibeToolChip } from "@/components/TagBadge";
import { VoteControl } from "@/components/VoteControl";
import { formatRelativeTime } from "@/lib/constants";
import { canDeleteApp, canEditApp, isAdmin } from "@/lib/permissions";
import {
  getAppBySlugOrId,
  getUserById,
  listTopProsAndCons,
} from "@/lib/repository";
import { buildAppSocialMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await props.params;
  const app = await getAppBySlugOrId(slug, null);

  if (!app) {
    return {
      title: "App Not Found",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  return buildAppSocialMetadata(app);
}

export default async function AppDetailPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  const session = await auth();
  const viewerId = session?.user?.id ?? null;

  const [app, viewer] = await Promise.all([
    getAppBySlugOrId(slug, viewerId),
    viewerId ? getUserById(viewerId) : Promise.resolve(null),
  ]);

  if (!app) {
    notFound();
  }

  const topPoints = await listTopProsAndCons(app.id, app.author.id, viewerId);
  const allowEdit = canEditApp(viewer, app.author.id);
  const allowDelete = canDeleteApp(viewer, app.author.id);
  const viewerIsAdmin = isAdmin(viewer);
  const wasEdited = app.updatedAt !== app.createdAt;

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-400 transition hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to feed</span>
        </Link>

        {(allowEdit || allowDelete) && (
          <div className="flex items-center gap-2">
            {allowEdit && (
              <Link
                href={`/apps/${app.slug}/edit`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:border-violet-500/60 hover:text-white"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit</span>
              </Link>
            )}
            {allowDelete && <DeleteAppButton slug={app.slug} />}
          </div>
        )}
      </div>

      <header className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-6 sm:p-8">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-3 sm:flex sm:flex-row sm:items-start sm:gap-5">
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

          <div className="contents sm:block sm:min-w-0 sm:flex-1 sm:space-y-4">
            <div className="contents sm:block sm:space-y-2">
              <div className="order-1 col-span-2 flex flex-wrap items-center gap-2 sm:order-none">
                <span className="rounded-lg border border-violet-500/30 bg-violet-500/10 px-2.5 py-0.5 text-xs font-semibold text-violet-300">
                  {app.category}
                </span>
                <span className="text-xs text-zinc-400">
                  Shipped {formatRelativeTime(app.createdAt)}
                  {wasEdited ? ` • Edited ${formatRelativeTime(app.updatedAt)}` : ""}
                </span>
              </div>

              <h1 className="order-2 col-start-1 self-center text-2xl font-extrabold tracking-tight text-white sm:order-none sm:text-3xl">
                {app.title}
              </h1>
              <p className="order-4 col-span-2 text-base text-zinc-300 sm:order-none">
                {app.tagline}
              </p>
            </div>

            <div className="order-5 col-span-2 flex flex-wrap items-center gap-2 sm:order-none">
              {app.vibeTools.map((tool) => (
                <VibeToolChip key={tool} tool={tool} />
              ))}
            </div>

            <div className="order-6 col-span-2 flex flex-wrap items-center justify-between gap-4 border-t border-zinc-800 pt-4 sm:order-none">
              <Link
                href={`/u/${app.author.handle}`}
                className="flex items-center gap-2.5 text-sm font-medium text-zinc-200 hover:text-white"
              >
                {app.author.avatarUrl ? (
                  <img
                    src={app.author.avatarUrl}
                    alt={app.author.name}
                    className="h-8 w-8 rounded-full bg-zinc-800 object-cover"
                  />
                ) : null}
                <div>
                  <div className="font-semibold text-white">
                    {app.author.name}
                  </div>
                  <div className="text-xs text-zinc-400">
                    @{app.author.handle}
                  </div>
                </div>
              </Link>

              <div className="flex flex-wrap items-center gap-2.5">
                {app.repoUrl && (
                  <a
                    href={app.repoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm font-semibold text-zinc-200 transition hover:border-zinc-500 hover:text-white"
                  >
                    <Code2 className="h-4 w-4" />
                    <span>Source Repo</span>
                  </a>
                )}
                <a
                  href={app.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-violet-600/25 transition hover:bg-violet-500"
                >
                  <span>Open Live App</span>
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </header>

      <GitHubRepositoryStats repoUrl={app.repoUrl} />

      <ScreenshotGallery screenshots={app.screenshots} title={app.title} />

      <div className="grid gap-6 md:grid-cols-5">
        <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 md:col-span-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-400">
            About this build
          </h2>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">
            {app.description}
          </p>
        </section>

        <section className="space-y-3 rounded-2xl border border-amber-500/20 bg-amber-500/5 p-5 md:col-span-2">
          <h2 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-amber-300">
            <Sparkles className="h-4 w-4" />
            <span>Vibe Story &amp; Prompts</span>
          </h2>
          {app.promptNotes ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">
              {app.promptNotes}
            </p>
          ) : (
            <p className="text-sm text-zinc-500">
              The maker didn&apos;t add prompt notes yet — check the pros &amp;
              cons below!
            </p>
          )}
        </section>
      </div>

      <ProsConsSection
        appSlug={app.slug}
        appAuthorId={app.author.id}
        isViewerAdmin={viewerIsAdmin}
        initialData={topPoints}
      />
    </div>
  );
}

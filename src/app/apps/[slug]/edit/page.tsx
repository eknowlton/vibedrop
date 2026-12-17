import { ArrowLeft, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { SubmitAppForm } from "@/components/SubmitAppForm";
import { canEditApp, isAdmin } from "@/lib/permissions";
import { getAppBySlugOrId, getUserById } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function EditAppPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  const session = await auth();

  if (!session?.user?.id) {
    redirect(`/signin?callbackUrl=${encodeURIComponent(`/apps/${slug}/edit`)}`);
  }

  const [app, actor] = await Promise.all([
    getAppBySlugOrId(slug, session.user.id),
    getUserById(session.user.id),
  ]);

  if (!app) {
    notFound();
  }

  if (!canEditApp(actor, app.author.id)) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-rose-500/30 bg-zinc-900/60 p-8 text-center">
        <h1 className="text-2xl font-bold text-white">Permission denied</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Only the maker (@{app.author.handle}) or an admin can edit this
          submission.
        </p>
        <Link
          href={`/apps/${app.slug}`}
          className="mt-5 inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2 text-sm font-semibold text-zinc-200 transition hover:border-zinc-500 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to {app.title}</span>
        </Link>
      </div>
    );
  }

  const isAdminEditingOthers =
    isAdmin(actor) && actor?.id !== app.author.id;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        href={`/apps/${app.slug}`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-400 transition hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to {app.title}</span>
      </Link>

      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          Edit submission
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Update links, vibe tools, description, or screenshots for{" "}
          <span className="font-semibold text-zinc-200">{app.title}</span>.
        </p>
      </div>

      {isAdminEditingOthers && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs font-medium text-amber-200">
          <ShieldCheck className="h-4 w-4 shrink-0 text-amber-300" />
          <span>
            Admin mode: you are editing a submission originally shipped by{" "}
            <strong>@{app.author.handle}</strong>.
          </span>
        </div>
      )}

      <SubmitAppForm mode="edit" initialApp={app} />
    </div>
  );
}

import Link from "next/link";
import { auth } from "@/auth";
import { SubmitAppForm } from "@/components/SubmitAppForm";

export const dynamic = "force-dynamic";

export default async function SubmitPage() {
  const session = await auth();

  if (!session?.user) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-zinc-800 bg-zinc-900/60 p-8 text-center">
        <h1 className="text-2xl font-bold text-white">
          Sign in to share your build
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Connect your GitHub account so makers and voters know who shipped it.
        </p>
        <Link
          href="/signin?callbackUrl=/submit"
          className="mt-5 inline-flex items-center rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-violet-500"
        >
          Sign in to continue
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          Share your vibe-coded app
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Drop a live link, tag the AI stack you used, and invite honest
          feedback from the community.
        </p>
      </div>

      <SubmitAppForm />
    </div>
  );
}

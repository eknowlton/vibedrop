"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("App render error:", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-lg rounded-3xl border border-rose-500/30 bg-zinc-900/70 p-8 text-center">
      <h2 className="text-xl font-bold text-white">Something went wrong</h2>
      <p className="mt-2 text-sm text-zinc-400">
        A temporary error occurred while loading this page.
      </p>
      <div className="mt-5 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-500"
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2 text-sm font-semibold text-zinc-200 transition hover:border-zinc-500"
        >
          Back to home
        </Link>
      </div>
    </div>
  );
}

"use client";

import { LogOut, User } from "lucide-react";
import { signOut, useSession } from "next-auth/react";
import Link from "next/link";

export function AuthActions() {
  const { data: session, status } = useSession();

  if (status === "loading") {
    return <div className="h-9 w-24 animate-pulse rounded-xl bg-zinc-800" />;
  }

  if (!session?.user) {
    return (
      <Link
        href="/signin"
        className="rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-sm font-semibold text-zinc-100 transition hover:border-zinc-500 hover:bg-zinc-800"
      >
        Sign in
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Link
        href={`/u/${session.user.handle}`}
        className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/90 px-2.5 py-1.5 text-sm font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-800"
      >
        {session.user.image ? (
          <img
            src={session.user.image}
            alt={session.user.name || session.user.handle}
            className="h-6 w-6 rounded-full bg-zinc-800 object-cover"
          />
        ) : (
          <User className="h-4 w-4 text-zinc-400" />
        )}
        <span className="max-w-[120px] truncate">@{session.user.handle}</span>
        {session.user.role === "admin" && (
          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">
            Admin
          </span>
        )}
      </Link>
      <button
        type="button"
        onClick={() => signOut({ callbackUrl: "/" })}
        title="Sign out"
        aria-label="Sign out"
        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900/90 text-zinc-400 transition hover:border-zinc-700 hover:text-white"
      >
        <LogOut className="h-4 w-4" />
      </button>
    </div>
  );
}

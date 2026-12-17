"use client";

import { Clock, Flame, LogOut, Plus, Sparkles, Trophy, User } from "lucide-react";
import { signOut, useSession } from "next-auth/react";
import Link from "next/link";

export function Navbar() {
  const { data: session, status } = useSession();

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="group flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-amber-500 text-white shadow-lg shadow-violet-500/20 transition-transform group-hover:scale-105">
              <Sparkles className="h-4.5 w-4.5" />
            </span>
            <div className="flex flex-col">
              <span className="text-base font-bold tracking-tight text-white">
                VibeDrop
              </span>
              <span className="hidden text-[11px] text-zinc-400 sm:block">
                Vibe-coded app repository
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            <Link
              href="/"
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-300 transition hover:bg-zinc-900 hover:text-white"
            >
              <Flame className="h-4 w-4 text-amber-400" />
              Discover
            </Link>
            <Link
              href="/top"
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-300 transition hover:bg-zinc-900 hover:text-white"
            >
              <Trophy className="h-4 w-4 text-emerald-400" />
              Top Voted
            </Link>
            <Link
              href="/new"
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-300 transition hover:bg-zinc-900 hover:text-white"
            >
              <Clock className="h-4 w-4 text-sky-400" />
              Newest
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm shadow-violet-600/30 transition hover:bg-violet-500"
          >
            <Plus className="h-4 w-4" />
            <span>Ship App</span>
          </Link>

          {status === "loading" ? (
            <div className="h-9 w-24 animate-pulse rounded-xl bg-zinc-800" />
          ) : session?.user ? (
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
                <span className="hidden max-w-[110px] truncate sm:inline">
                  @{session.user.handle}
                </span>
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
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900/90 text-zinc-400 transition hover:border-zinc-700 hover:text-white"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Link
              href="/signin"
              className="rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-sm font-semibold text-zinc-100 transition hover:border-zinc-500 hover:bg-zinc-800"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

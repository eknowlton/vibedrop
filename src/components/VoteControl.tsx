"use client";

import { ArrowBigDown, ArrowBigUp } from "lucide-react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { trackEvent } from "@/lib/analytics";

interface VoteControlProps {
  slug: string;
  initialNetScore: number;
  initialUpvotes: number;
  initialDownvotes: number;
  initialUserVote: 1 | -1 | 0;
  orientation?: "vertical" | "horizontal" | "responsive";
}

export function VoteControl({
  slug,
  initialNetScore,
  initialUpvotes,
  initialDownvotes,
  initialUserVote,
  orientation = "vertical",
}: VoteControlProps) {
  const { data: session } = useSession();
  const router = useRouter();
  const [netScore, setNetScore] = useState(initialNetScore);
  const [upvotes, setUpvotes] = useState(initialUpvotes);
  const [downvotes, setDownvotes] = useState(initialDownvotes);
  const [userVote, setUserVote] = useState<1 | -1 | 0>(initialUserVote);
  const [busy, setBusy] = useState(false);

  async function handleVote(clicked: 1 | -1) {
    if (!session?.user) {
      router.push(`/signin?callbackUrl=${encodeURIComponent(`/apps/${slug}`)}`);
      return;
    }
    if (busy) return;

    const nextVote: 1 | -1 | 0 = userVote === clicked ? 0 : clicked;
    const prev = { netScore, upvotes, downvotes, userVote };

    // Optimistic update
    let nextUp = upvotes;
    let nextDown = downvotes;
    if (userVote === 1) nextUp -= 1;
    if (userVote === -1) nextDown -= 1;
    if (nextVote === 1) nextUp += 1;
    if (nextVote === -1) nextDown += 1;

    setUserVote(nextVote);
    setUpvotes(nextUp);
    setDownvotes(nextDown);
    setNetScore(nextUp - nextDown);
    setBusy(true);

    try {
      const res = await fetch(`/api/apps/${encodeURIComponent(slug)}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: nextVote }),
      });

      if (res.status === 401) {
        setUserVote(prev.userVote);
        setUpvotes(prev.upvotes);
        setDownvotes(prev.downvotes);
        setNetScore(prev.netScore);
        router.push(`/signin?callbackUrl=${encodeURIComponent(`/apps/${slug}`)}`);
        return;
      }

      if (!res.ok) {
        throw new Error("Vote failed");
      }

      const data = await res.json();
      setUpvotes(data.upvotesCount);
      setDownvotes(data.downvotesCount);
      setNetScore(data.netScore);
      setUserVote(data.userVote);
      trackEvent("app_vote", {
        vote: nextVote === 0 ? "removed" : nextVote === 1 ? "upvote" : "downvote",
      });
    } catch {
      setUserVote(prev.userVote);
      setUpvotes(prev.upvotes);
      setDownvotes(prev.downvotes);
      setNetScore(prev.netScore);
    } finally {
      setBusy(false);
    }
  }

  const orientationClasses =
    orientation === "horizontal"
      ? "inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900/90 p-1"
      : orientation === "responsive"
        ? "flex flex-row items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900/90 p-1 sm:flex-col sm:gap-0.5 sm:p-1.5"
        : "flex flex-col items-center gap-0.5 rounded-xl border border-zinc-800 bg-zinc-900/90 p-1.5";

  return (
    <div
      className={orientationClasses}
      title={`${upvotes} upvotes • ${downvotes} downvotes`}
    >
      <button
        type="button"
        onClick={() => handleVote(1)}
        aria-label="Upvote app"
        aria-pressed={userVote === 1}
        className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg p-1.5 transition sm:min-h-0 sm:min-w-0 ${
          userVote === 1
            ? "bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/40"
            : "text-zinc-400 hover:bg-zinc-800 hover:text-emerald-400"
        }`}
      >
        <ArrowBigUp
          className={`h-5 w-5 ${userVote === 1 ? "fill-emerald-400" : ""}`}
        />
      </button>

      <span
        className={`min-w-[2ch] px-1 text-center text-sm font-bold tabular-nums ${
          userVote === 1
            ? "text-emerald-400"
            : userVote === -1
              ? "text-rose-400"
              : "text-zinc-100"
        }`}
      >
        {netScore}
      </span>

      <button
        type="button"
        onClick={() => handleVote(-1)}
        aria-label="Downvote app"
        aria-pressed={userVote === -1}
        className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg p-1.5 transition sm:min-h-0 sm:min-w-0 ${
          userVote === -1
            ? "bg-rose-500/20 text-rose-400 ring-1 ring-rose-500/40"
            : "text-zinc-400 hover:bg-zinc-800 hover:text-rose-400"
        }`}
      >
        <ArrowBigDown
          className={`h-5 w-5 ${userVote === -1 ? "fill-rose-400" : ""}`}
        />
      </button>
    </div>
  );
}

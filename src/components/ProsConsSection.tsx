"use client";

import {
  ChevronDown,
  ChevronUp,
  MinusCircle,
  Plus,
  PlusCircle,
  Trash2,
} from "lucide-react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { trackEvent } from "@/lib/analytics";
import { formatRelativeTime, type PointKind } from "@/lib/constants";
import type { AppPoint, TopProsConsResult } from "@/lib/types";

interface ProsConsSectionProps {
  appSlug: string;
  appAuthorId: string;
  isViewerAdmin?: boolean;
  initialData: TopProsConsResult;
}

function SmallPointVote({
  point,
  busy,
  onVote,
}: {
  point: AppPoint;
  busy: boolean;
  onVote: (pointId: string, clicked: 1 | -1, current: 1 | -1 | 0) => void;
}) {
  return (
    <div
      className="flex shrink-0 flex-col items-center gap-0.5 rounded-lg border border-zinc-800 bg-zinc-950/90 p-1"
      title={`${point.upvotesCount} upvotes • ${point.downvotesCount} downvotes`}
    >
      <button
        type="button"
        disabled={busy}
        onClick={() => onVote(point.id, 1, point.userVote)}
        aria-label={`Upvote ${point.kind}`}
        aria-pressed={point.userVote === 1}
        className={`rounded p-0.5 transition ${
          point.userVote === 1
            ? "bg-emerald-500/20 text-emerald-400"
            : "text-zinc-500 hover:bg-zinc-800 hover:text-emerald-400"
        }`}
      >
        <ChevronUp className="h-3.5 w-3.5" />
      </button>

      <span
        className={`min-w-[2ch] text-center text-xs font-bold leading-none tabular-nums ${
          point.userVote === 1
            ? "text-emerald-400"
            : point.userVote === -1
              ? "text-rose-400"
              : "text-zinc-200"
        }`}
      >
        {point.netScore}
      </span>

      <button
        type="button"
        disabled={busy}
        onClick={() => onVote(point.id, -1, point.userVote)}
        aria-label={`Downvote ${point.kind}`}
        aria-pressed={point.userVote === -1}
        className={`rounded p-0.5 transition ${
          point.userVote === -1
            ? "bg-rose-500/20 text-rose-400"
            : "text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
        }`}
      >
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function PointColumn({
  kind,
  items,
  totalCount,
  appSlug,
  appAuthorId,
  currentUserId,
  isViewerAdmin,
  busyPointId,
  onVote,
  onDelete,
  onAdd,
}: {
  kind: PointKind;
  items: AppPoint[];
  totalCount: number;
  appSlug: string;
  appAuthorId: string;
  currentUserId: string | null;
  isViewerAdmin: boolean;
  busyPointId: string | null;
  onVote: (pointId: string, clicked: 1 | -1, current: 1 | -1 | 0) => void;
  onDelete: (pointId: string) => void;
  onAdd: (kind: PointKind, body: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isPro = kind === "pro";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const trimmed = draft.trim();
    if (trimmed.length < 4) {
      setError("Write at least 4 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const enteredTop5 = await onAdd(kind, trimmed);
      setDraft("");
      if (!enteredTop5) {
        setNotice(
          "Saved! Currently ranked below the top 5 — community upvotes can push it in.",
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add item");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 sm:p-5 ${
        isPro
          ? "border-emerald-500/25 bg-emerald-500/[0.03]"
          : "border-rose-500/25 bg-rose-500/[0.03]"
      }`}
    >
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {isPro ? (
              <PlusCircle className="h-5 w-5 text-emerald-400" />
            ) : (
              <MinusCircle className="h-5 w-5 text-rose-400" />
            )}
            <h3 className="text-base font-bold text-white">
              {isPro ? "Top 5 Pros" : "Top 5 Cons"}
            </h3>
          </div>
          <span className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[11px] font-medium text-zinc-400">
            {totalCount > 5 ? `Showing top 5 of ${totalCount}` : `${totalCount} total`}
          </span>
        </div>

        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/50 p-5 text-center text-xs text-zinc-400">
            {isPro
              ? "No pros added yet. Share what shines!"
              : "No cons added yet. Spot a rough edge?"}
          </div>
        ) : (
          <ul className="space-y-2.5">
            {items.map((pt, index) => {
              const canDelete =
                isViewerAdmin ||
                currentUserId === pt.author.id ||
                currentUserId === appAuthorId;
              return (
                <li
                  key={pt.id}
                  className="flex items-start gap-3 rounded-xl border border-zinc-800/80 bg-zinc-900/70 p-3"
                >
                  <SmallPointVote
                    point={pt}
                    busy={busyPointId === pt.id}
                    onVote={onVote}
                  />

                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm leading-snug text-zinc-100">
                      <span
                        className={`mr-1.5 text-xs font-bold ${
                          isPro ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        #{index + 1}
                      </span>
                      {pt.body}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                      <Link
                        href={`/u/${pt.author.handle}`}
                        className="font-medium text-zinc-300 hover:text-white"
                      >
                        @{pt.author.handle}
                      </Link>
                      {pt.isMaker && (
                        <span className="rounded border border-amber-500/40 bg-amber-500/15 px-1 py-0.2 text-[10px] font-bold uppercase text-amber-300">
                          Maker
                        </span>
                      )}
                      <span>•</span>
                      <span>{formatRelativeTime(pt.createdAt)}</span>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => onDelete(pt.id)}
                          aria-label="Delete point"
                          className="ml-auto inline-flex items-center gap-1 text-zinc-500 transition hover:text-rose-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {currentUserId ? (
        <form onSubmit={handleSubmit} className="space-y-2 border-t border-zinc-800/70 pt-3">
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={220}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                isPro
                  ? "Add a pro (e.g. Fast keyboard UX)..."
                  : "Add a con (e.g. Slow on mobile Safari)..."
              }
              className="min-w-0 flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-base text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none sm:text-xs"
            />
            <button
              type="submit"
              disabled={submitting}
              className={`inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition disabled:opacity-50 sm:min-h-0 sm:px-3 ${
                isPro
                  ? "bg-emerald-600 hover:bg-emerald-500"
                  : "bg-rose-600 hover:bg-rose-500"
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{submitting ? "Adding..." : isPro ? "Add Pro" : "Add Con"}</span>
            </button>
          </div>
          {error && <p className="text-xs text-rose-400">{error}</p>}
          {notice && <p className="text-xs text-amber-300">{notice}</p>}
        </form>
      ) : (
        <div className="border-t border-zinc-800/70 pt-3 text-xs text-zinc-400">
          <Link
            href={`/signin?callbackUrl=${encodeURIComponent(`/apps/${appSlug}#pros-cons`)}`}
            className="font-semibold text-violet-400 hover:text-violet-300"
          >
            Sign in
          </Link>{" "}
          to add or vote on {isPro ? "pros" : "cons"}.
        </div>
      )}
    </div>
  );
}

export function ProsConsSection({
  appSlug,
  appAuthorId,
  isViewerAdmin = false,
  initialData,
}: ProsConsSectionProps) {
  const { data: session } = useSession();
  const router = useRouter();
  const [data, setData] = useState<TopProsConsResult>(initialData);
  const [busyPointId, setBusyPointId] = useState<string | null>(null);

  const currentUserId = session?.user?.id ?? null;

  async function handleVote(pointId: string, clicked: 1 | -1, current: 1 | -1 | 0) {
    if (!currentUserId) {
      router.push(`/signin?callbackUrl=${encodeURIComponent(`/apps/${appSlug}#pros-cons`)}`);
      return;
    }
    const nextVote: 1 | -1 | 0 = current === clicked ? 0 : clicked;
    setBusyPointId(pointId);
    try {
      const res = await fetch(
        `/api/apps/${encodeURIComponent(appSlug)}/points/${encodeURIComponent(pointId)}/vote`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ value: nextVote }),
        },
      );
      if (res.status === 401) {
        router.push(`/signin?callbackUrl=${encodeURIComponent(`/apps/${appSlug}#pros-cons`)}`);
        return;
      }
      if (!res.ok) return;
      const json = await res.json();
      if (json.topData) {
        setData(json.topData);
      }
      trackEvent("pros_cons_vote", {
        point_type: "community_point",
        vote: nextVote === 0 ? "removed" : nextVote === 1 ? "upvote" : "downvote",
      });
    } finally {
      setBusyPointId(null);
    }
  }

  async function handleAdd(kind: PointKind, body: string): Promise<boolean> {
    const res = await fetch(`/api/apps/${encodeURIComponent(appSlug)}/points`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, body }),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || "Failed to add");
    }
    trackEvent("pros_cons_submission", { point_type: kind });
    if (json.topData) {
      setData(json.topData);
      const list: AppPoint[] =
        kind === "pro" ? json.topData.pros : json.topData.cons;
      return list.some((p) => p.id === json.pointId);
    }
    return true;
  }

  async function handleDelete(pointId: string) {
    const res = await fetch(
      `/api/apps/${encodeURIComponent(appSlug)}/points/${encodeURIComponent(pointId)}`,
      { method: "DELETE" },
    );
    if (!res.ok) return;
    const json = await res.json();
    if (json.topData) {
      setData(json.topData);
    }
  }

  return (
    <section id="pros-cons" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold text-white">
          Community Pros &amp; Cons
        </h2>
        <p className="text-xs text-zinc-400">
          Vote on pros and cons — only the top-rated 5 of each are shown.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <PointColumn
          kind="pro"
          items={data.pros}
          totalCount={data.totalProsCount}
          appSlug={appSlug}
          appAuthorId={appAuthorId}
          currentUserId={currentUserId}
          isViewerAdmin={isViewerAdmin}
          busyPointId={busyPointId}
          onVote={handleVote}
          onDelete={handleDelete}
          onAdd={handleAdd}
        />

        <PointColumn
          kind="con"
          items={data.cons}
          totalCount={data.totalConsCount}
          appSlug={appSlug}
          appAuthorId={appAuthorId}
          currentUserId={currentUserId}
          isViewerAdmin={isViewerAdmin}
          busyPointId={busyPointId}
          onVote={handleVote}
          onDelete={handleDelete}
          onAdd={handleAdd}
        />
      </div>
    </section>
  );
}

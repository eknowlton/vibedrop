"use client";

import { ArrowRight, Clock, Flame, Search, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  APP_CATEGORIES,
  TOP_TIMEFRAMES,
  VIBE_TOOLS,
  type FeedSort,
  type Timeframe,
} from "@/lib/constants";
import type { AppListing, PaginationMeta } from "@/lib/types";
import { AppCard } from "./AppCard";
import { Pagination } from "./Pagination";

interface FeedExplorerProps {
  initialApps: AppListing[];
  initialPagination: PaginationMeta;
  basePath?: string;
  lockedSort?: FeedSort;
  initialSort?: FeedSort;
  initialTimeframe?: Timeframe;
  initialCategory?: string;
  initialTool?: string;
  initialSearch?: string;
  showTimeframeFilter?: boolean;
  showRanks?: boolean;
  paginate?: boolean;
}

const SORT_OPTIONS: { id: FeedSort; label: string; icon: typeof Flame }[] = [
  { id: "hot", label: "Hot", icon: Flame },
  { id: "top", label: "Top", icon: Trophy },
  { id: "new", label: "New", icon: Clock },
];

export function FeedExplorer({
  initialApps,
  initialPagination,
  basePath = "/",
  lockedSort,
  initialSort = "hot",
  initialTimeframe = "all",
  initialCategory = "all",
  initialTool = "all",
  initialSearch = "",
  showTimeframeFilter = false,
  showRanks = false,
  paginate = true,
}: FeedExplorerProps) {
  const [apps, setApps] = useState<AppListing[]>(initialApps);
  const [pagination, setPagination] = useState<PaginationMeta>(initialPagination);
  const [sort, setSort] = useState<FeedSort>(lockedSort ?? initialSort);
  const [timeframe, setTimeframe] = useState<Timeframe>(initialTimeframe);
  const [category, setCategory] = useState<string>(initialCategory);
  const [tool, setTool] = useState<string>(initialTool);
  const [search, setSearch] = useState<string>(initialSearch);
  const [page, setPage] = useState<number>(initialPagination.page);
  const [loading, setLoading] = useState(false);

  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (!lockedSort) params.set("sort", sort);
        if (timeframe !== "all") params.set("timeframe", timeframe);
        if (category !== "all") params.set("category", category);
        if (tool !== "all") params.set("tool", tool);
        if (search.trim()) params.set("q", search.trim());
        if (paginate && page > 1) params.set("page", String(page));

        const nextUrl = params.toString()
          ? `${basePath}?${params.toString()}`
          : basePath;
        window.history.replaceState(null, "", nextUrl);

        const apiParams = new URLSearchParams(params);
        apiParams.set("sort", lockedSort ?? sort);
        apiParams.set("page", paginate ? String(page) : "1");
        apiParams.set("pageSize", String(pagination.pageSize));

        const res = await fetch(`/api/apps?${apiParams.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        setApps(data.apps ?? []);
        if (data.pagination) {
          setPagination(data.pagination);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          console.error(err);
        }
      } finally {
        setLoading(false);
      }
    }, 140);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [sort, timeframe, category, tool, search, page, lockedSort, basePath, pagination.pageSize, paginate]);

  function updateSort(nextSort: FeedSort) {
    setSort(nextSort);
    setPage(1);
  }

  function updateTimeframe(nextTimeframe: Timeframe) {
    setTimeframe(nextTimeframe);
    setPage(1);
  }

  function updateCategory(nextCategory: string) {
    setCategory(nextCategory);
    setPage(1);
  }

  function updateTool(nextTool: string) {
    setTool(nextTool);
    setPage(1);
  }

  function updateSearch(nextSearch: string) {
    setSearch(nextSearch);
    setPage(1);
  }

  function handlePageChange(nextPage: number) {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const activeSort = lockedSort ?? sort;
  const shouldShowTimeframe = showTimeframeFilter || activeSort === "top";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {!lockedSort ? (
            <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-950 p-1">
              {SORT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = sort === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateSort(opt.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${
                      active
                        ? "bg-zinc-800 text-white shadow-sm"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${
                        active ? "text-amber-400" : "text-zinc-500"
                      }`}
                    />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          ) : shouldShowTimeframe ? (
            <div className="inline-flex flex-wrap rounded-xl border border-zinc-800 bg-zinc-950 p-1">
              {TOP_TIMEFRAMES.map((tf) => {
                const active = timeframe === tf.id;
                return (
                  <button
                    key={tf.id}
                    type="button"
                    onClick={() => updateTimeframe(tf.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                      active
                        ? "bg-zinc-800 text-white shadow-sm"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {tf.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="text-xs font-medium text-zinc-400">
              {pagination.totalItems} {pagination.totalItems === 1 ? "build" : "builds"}
            </div>
          )}

          <div className="flex flex-1 flex-col gap-2 sm:max-w-md sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="search"
                value={search}
                onChange={(e) => updateSearch(e.target.value)}
                placeholder="Search apps, makers, tags..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by AI tool"
              value={tool}
              onChange={(e) => updateTool(e.target.value)}
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
            >
              <option value="all">All AI tools</option>
              {VIBE_TOOLS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!lockedSort && shouldShowTimeframe && (
          <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800/70 pt-3">
            <span className="text-xs font-semibold text-zinc-400">Window:</span>
            {TOP_TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                type="button"
                onClick={() => updateTimeframe(tf.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  timeframe === tf.id
                    ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40"
                    : "border border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => updateCategory("all")}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              category === "all"
                ? "bg-violet-600 text-white"
                : "border border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
            }`}
          >
            All Categories
          </button>
          {APP_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => updateCategory(cat)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                category === cat
                  ? "bg-violet-600 text-white"
                  : "border border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {loading && apps.length === 0 ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/40"
            />
          ))}
        </div>
      ) : apps.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-12 text-center">
          <p className="text-base font-semibold text-zinc-200">
            No vibe-coded apps matched those filters.
          </p>
          <p className="mt-1 text-sm text-zinc-400">
            Try clearing your search or widening the time window!
          </p>
        </div>
      ) : (
        <div className={`space-y-4 transition-opacity ${loading ? "opacity-70" : ""}`}>
          {apps.map((app, index) => (
            <AppCard
              key={app.id}
              app={app}
              rank={
                showRanks
                  ? (pagination.page - 1) * pagination.pageSize + index + 1
                  : undefined
              }
            />
          ))}
        </div>
      )}

      {paginate ? (
        <Pagination
          pagination={pagination}
          onPageChange={handlePageChange}
          itemLabel="apps"
        />
      ) : (
        <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 px-4 py-3 text-xs text-zinc-400 sm:flex-row">
          <span>
            Showing top {Math.min(pagination.pageSize, apps.length)} of{" "}
            <span className="font-semibold text-zinc-200">
              {pagination.totalItems}
            </span>{" "}
            matching builds
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/top"
              className="inline-flex items-center gap-1 font-semibold text-amber-300 transition hover:text-amber-200"
            >
              <span>Browse all Top Voted</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <span className="text-zinc-700">•</span>
            <Link
              href="/new"
              className="inline-flex items-center gap-1 font-semibold text-sky-300 transition hover:text-sky-200"
            >
              <span>Browse all Newest</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

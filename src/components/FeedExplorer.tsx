"use client";

import { Clock, Flame, Search, Trophy } from "lucide-react";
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
  initialSort?: FeedSort;
  initialTimeframe?: Timeframe;
  initialCategory?: string;
  initialTool?: string;
  initialSearch?: string;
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
  initialSort = "hot",
  initialTimeframe = "all",
  initialCategory = "all",
  initialTool = "all",
  initialSearch = "",
}: FeedExplorerProps) {
  const [apps, setApps] = useState<AppListing[]>(initialApps);
  const [pagination, setPagination] = useState<PaginationMeta>(initialPagination);
  const [sort, setSort] = useState<FeedSort>(initialSort);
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
        if (sort !== "hot") params.set("sort", sort);
        if (timeframe !== "all") params.set("timeframe", timeframe);
        if (category !== "all") params.set("category", category);
        if (tool !== "all") params.set("tool", tool);
        if (search.trim()) params.set("q", search.trim());
        if (page > 1) params.set("page", String(page));

        const nextUrl = params.toString()
          ? `${basePath}?${params.toString()}`
          : basePath;
        window.history.replaceState(null, "", nextUrl);

        const apiParams = new URLSearchParams(params);
        apiParams.set("sort", sort);
        apiParams.set("page", String(page));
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
  }, [sort, timeframe, category, tool, search, page, basePath, pagination.pageSize]);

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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3.5 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-3.5 sm:gap-4 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid w-full grid-cols-3 rounded-xl border border-zinc-800 bg-zinc-950 p-1 sm:inline-flex sm:w-auto">
            {SORT_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = sort === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateSort(opt.id)}
                  className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition sm:min-h-0 sm:px-3.5 ${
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

          <div className="flex flex-1 flex-col gap-2 sm:max-w-md sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="search"
                value={search}
                onChange={(e) => updateSearch(e.target.value)}
                placeholder="Search apps, makers, tags..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pl-9 pr-3 text-base text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none sm:py-2 sm:text-sm"
              />
            </div>

            <select
              aria-label="Filter by AI tool"
              value={tool}
              onChange={(e) => updateTool(e.target.value)}
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-base text-zinc-200 focus:border-violet-500 focus:outline-none sm:py-2 sm:text-sm"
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

        {sort === "top" && (
          <div className="flex flex-nowrap items-center gap-2 overflow-x-auto border-t border-zinc-800/70 pt-3 no-scrollbar sm:flex-wrap sm:overflow-visible">
            <span className="shrink-0 text-xs font-semibold text-zinc-400">Window:</span>
            {TOP_TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                type="button"
                onClick={() => updateTimeframe(tf.id)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:px-2.5 sm:py-1 ${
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

        <div className="-mx-1 flex flex-nowrap gap-2 overflow-x-auto px-1 pb-0.5 no-scrollbar sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
          <button
            type="button"
            onClick={() => updateCategory("all")}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition sm:px-3 sm:py-1 ${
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
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition sm:px-3 sm:py-1 ${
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
                sort === "top"
                  ? (pagination.page - 1) * pagination.pageSize + index + 1
                  : undefined
              }
            />
          ))}
        </div>
      )}

      <Pagination
        pagination={pagination}
        onPageChange={handlePageChange}
        itemLabel="apps"
      />
    </div>
  );
}

"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { PaginationMeta } from "@/lib/types";

interface PaginationProps {
  pagination: PaginationMeta;
  onPageChange?: (page: number) => void;
  baseHref?: string;
  itemLabel?: string;
}

function getPageWindow(current: number, total: number): (number | "ellipsis")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: (number | "ellipsis")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push("ellipsis");
  pages.push(total);
  return pages;
}

export function Pagination({
  pagination,
  onPageChange,
  baseHref,
  itemLabel = "apps",
}: PaginationProps) {
  const { page, pageSize, totalItems, totalPages, hasNextPage, hasPrevPage } =
    pagination;

  if (totalItems === 0) return null;

  const startItem = (page - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, page * pageSize);
  const pageWindow = getPageWindow(page, totalPages);

  function renderPageControl(
    targetPage: number,
    label: React.ReactNode,
    disabled: boolean,
    active = false,
    key?: string,
  ) {
    const className = active
      ? "inline-flex min-w-9 items-center justify-center rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-bold text-white"
      : disabled
        ? "inline-flex min-w-9 cursor-not-allowed items-center justify-center rounded-xl border border-zinc-800/70 bg-zinc-950/40 px-3 py-1.5 text-xs font-medium text-zinc-600"
        : "inline-flex min-w-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-900 hover:text-white";

    if (disabled || active) {
      return (
        <span key={key} className={className} aria-current={active ? "page" : undefined}>
          {label}
        </span>
      );
    }

    if (baseHref && !onPageChange) {
      const separator = baseHref.includes("?") ? "&" : "?";
      const href = targetPage <= 1 ? baseHref : `${baseHref}${separator}page=${targetPage}`;
      return (
        <Link key={key} href={href} className={className}>
          {label}
        </Link>
      );
    }

    return (
      <button
        key={key}
        type="button"
        onClick={() => onPageChange?.(targetPage)}
        className={className}
      >
        {label}
      </button>
    );
  }

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 px-4 py-3 sm:flex-row"
    >
      <p className="text-xs text-zinc-400">
        Showing <span className="font-semibold text-zinc-200">{startItem}</span>
        –<span className="font-semibold text-zinc-200">{endItem}</span> of{" "}
        <span className="font-semibold text-zinc-200">{totalItems}</span>{" "}
        {itemLabel}
      </p>

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {renderPageControl(
            page - 1,
            <span className="inline-flex items-center gap-1">
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </span>,
            !hasPrevPage,
            false,
            "prev",
          )}

          {pageWindow.map((entry, idx) =>
            entry === "ellipsis" ? (
              <span
                key={`ellipsis-${idx}`}
                className="px-1.5 text-xs text-zinc-500"
              >
                …
              </span>
            ) : (
              renderPageControl(entry, entry, false, entry === page, `p-${entry}`)
            ),
          )}

          {renderPageControl(
            page + 1,
            <span className="inline-flex items-center gap-1">
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </span>,
            !hasNextPage,
            false,
            "next",
          )}
        </div>
      )}
    </nav>
  );
}

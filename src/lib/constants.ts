export const APP_CATEGORIES = [
  "AI & Agents",
  "Dev Tools",
  "Productivity",
  "Games",
  "Creative",
  "Social",
  "Utilities",
] as const;

export type AppCategory = (typeof APP_CATEGORIES)[number];

export const VIBE_TOOLS = [
  "Antigravity",
  "Cursor",
  "Claude Code",
  "v0",
  "Lovable",
  "Bolt",
  "Windsurf",
  "Replit Agent",
  "GitHub Copilot",
  "Other",
] as const;

export type VibeTool = (typeof VIBE_TOOLS)[number];

export const POINT_KINDS = ["pro", "con"] as const;
export type PointKind = (typeof POINT_KINDS)[number];

export const CLAIM_METHODS = [
  "github_owner",
  "well_known",
  "meta_tag",
  "manual",
] as const;
export type ClaimMethod = (typeof CLAIM_METHODS)[number];

export const CLAIM_STATUSES = ["pending", "approved", "rejected"] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const TOP_POINTS_LIMIT = 5;

export const FEED_SORTS = ["hot", "top", "new"] as const;
export type FeedSort = (typeof FEED_SORTS)[number];

export const TOP_TIMEFRAMES = [
  { id: "all", label: "All Time" },
  { id: "month", label: "This Month" },
  { id: "week", label: "This Week" },
  { id: "today", label: "Today" },
] as const;

export type Timeframe = (typeof TOP_TIMEFRAMES)[number]["id"];

export const DEFAULT_PAGE_SIZE = 12;
export const MAX_PAGE_SIZE = 50;

export function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || "vibe-app";
}

/**
 * HackerNews / Reddit-inspired gravity ranking score.
 * Balances net votes with recency so fresh standout apps surface naturally.
 */
export function computeHotScore(
  upvotes: number,
  downvotes: number,
  createdAtIso: string,
  nowMs: number = Date.now(),
): number {
  const net = upvotes - downvotes;
  const createdMs = Date.parse(createdAtIso);
  const ageHours = Math.max(
    0,
    (nowMs - (Number.isFinite(createdMs) ? createdMs : nowMs)) / 3_600_000,
  );
  const sign = net >= 0 ? 1 : -1;
  // +1 offset keeps brand-new apps with 0 net votes above older negative ones
  const numerator = sign * Math.pow(Math.abs(net) + 1, 1.05);
  return numerator / Math.pow(ageHours + 2, 1.5);
}

export function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - Date.parse(isoDate);
  if (!Number.isFinite(diffMs) || diffMs < 0) return "just now";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

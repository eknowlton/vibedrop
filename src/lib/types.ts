import type {
  AppCategory,
  FeedSort,
  PointKind,
  Timeframe,
  VibeTool,
} from "./constants";

export type UserRole = "user" | "admin";

export interface UserProfile {
  id: string;
  handle: string;
  name: string;
  avatarUrl: string | null;
  provider: string;
  role: UserRole;
  bio: string | null;
  createdAt: string;
}

export interface AppListing {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  description: string;
  liveUrl: string;
  repoUrl: string | null;
  category: AppCategory;
  vibeTools: VibeTool[];
  promptNotes: string | null;
  screenshots: string[];
  author: {
    id: string;
    handle: string;
    name: string;
    avatarUrl: string | null;
  };
  upvotesCount: number;
  downvotesCount: number;
  netScore: number;
  prosCount: number;
  consCount: number;
  userVote: 1 | -1 | 0;
  hotScore: number;
  createdAt: string;
  updatedAt: string;
}

export interface AppPoint {
  id: string;
  appId: string;
  kind: PointKind;
  body: string;
  upvotesCount: number;
  downvotesCount: number;
  netScore: number;
  userVote: 1 | -1 | 0;
  isMaker: boolean;
  createdAt: string;
  author: {
    id: string;
    handle: string;
    name: string;
    avatarUrl: string | null;
  };
}

export interface TopProsConsResult {
  pros: AppPoint[];
  cons: AppPoint[];
  totalProsCount: number;
  totalConsCount: number;
}

export interface FeedQuery {
  sort?: FeedSort;
  timeframe?: Timeframe;
  category?: string;
  tool?: string;
  search?: string;
  authorHandle?: string;
  viewerUserId?: string | null;
  page?: number;
  pageSize?: number;
  limit?: number;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}

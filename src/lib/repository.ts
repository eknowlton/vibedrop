import crypto from "node:crypto";
import type { Pool, QueryResultRow } from "pg";
import {
  canAutoApproveGitHubClaim,
  verifyLiveUrlClaim,
} from "./claims";
import {
  computeHotScore,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  slugifyTitle,
  TOP_POINTS_LIMIT,
  type AppCategory,
  type ClaimMethod,
  type ClaimStatus,
  type PointKind,
  type Timeframe,
  type VibeTool,
} from "./constants";
import { ensureDbSchema, withTransaction } from "./db";
import {
  canDeleteApp,
  canDeletePoint,
  canEditApp,
  isAdmin,
  resolveEffectiveRole,
} from "./permissions";
import { ensureSeedData } from "./seed";
import type {
  AppClaim,
  AppListing,
  AppPoint,
  FeedQuery,
  PaginatedResult,
  TopProsConsResult,
  UserProfile,
  UserRole,
} from "./types";
import type {
  CreateAppInput,
  CreateClaimInput,
  CreatePointInput,
  ReviewClaimInput,
} from "./validation";

async function getReadyDb(): Promise<Pool> {
  const pool = await ensureDbSchema();
  await ensureSeedData(pool);
  return pool;
}

function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  return String(val ?? new Date().toISOString());
}

function parseJsonArray<T>(raw: unknown, fallback: T[] = []): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw !== "string") return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function mapAppRow(row: QueryResultRow, nowMs: number): AppListing {
  const upvotesCount = Number(row.upvotes_count ?? 0);
  const downvotesCount = Number(row.downvotes_count ?? 0);
  const createdAt = toIsoString(row.created_at);
  const rawVote = Number(row.user_vote ?? 0);
  const userVote: 1 | -1 | 0 = rawVote === 1 ? 1 : rawVote === -1 ? -1 : 0;

  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    tagline: String(row.tagline),
    description: String(row.description),
    liveUrl: String(row.live_url),
    repoUrl: row.repo_url ? String(row.repo_url) : null,
    category: String(row.category) as AppCategory,
    vibeTools: parseJsonArray<VibeTool>(row.vibe_tools),
    promptNotes: row.prompt_notes ? String(row.prompt_notes) : null,
    screenshots: parseJsonArray<string>(row.screenshots),
    author: {
      id: String(row.author_id),
      handle: String(row.author_handle),
      name: String(row.author_name),
      avatarUrl: row.author_avatar_url ? String(row.author_avatar_url) : null,
    },
    submittedBy:
      row.submitted_by_id && row.submitted_by_handle
        ? {
            id: String(row.submitted_by_id),
            handle: String(row.submitted_by_handle),
            name: String(row.submitted_by_name ?? row.submitted_by_handle),
            avatarUrl: row.submitted_by_avatar_url
              ? String(row.submitted_by_avatar_url)
              : null,
          }
        : null,
    claimedAt: row.claimed_at ? toIsoString(row.claimed_at) : null,
    upvotesCount,
    downvotesCount,
    netScore: upvotesCount - downvotesCount,
    prosCount: Number(row.pros_count ?? 0),
    consCount: Number(row.cons_count ?? 0),
    userVote,
    hotScore: computeHotScore(upvotesCount, downvotesCount, createdAt, nowMs),
    createdAt,
    updatedAt: toIsoString(row.updated_at),
  };
}

function mapPointRow(row: QueryResultRow, appAuthorId: string): AppPoint {
  const upvotesCount = Number(row.upvotes_count ?? 0);
  const downvotesCount = Number(row.downvotes_count ?? 0);
  const rawVote = Number(row.user_vote ?? 0);
  const userVote: 1 | -1 | 0 = rawVote === 1 ? 1 : rawVote === -1 ? -1 : 0;
  const authorId = String(row.author_id);

  return {
    id: String(row.id),
    appId: String(row.app_id),
    kind: String(row.kind) as PointKind,
    body: String(row.body),
    upvotesCount,
    downvotesCount,
    netScore: upvotesCount - downvotesCount,
    userVote,
    isMaker: authorId === appAuthorId,
    createdAt: toIsoString(row.created_at),
    author: {
      id: authorId,
      handle: String(row.author_handle),
      name: String(row.author_name),
      avatarUrl: row.author_avatar_url ? String(row.author_avatar_url) : null,
    },
  };
}

function mapUserRow(row: QueryResultRow): UserProfile {
  const handle = String(row.handle);
  return {
    id: String(row.id),
    handle,
    name: String(row.name),
    avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
    provider: String(row.provider),
    role: resolveEffectiveRole(row.role ? String(row.role) : null, handle),
    bio: row.bio ? String(row.bio) : null,
    createdAt: toIsoString(row.created_at),
  };
}

function sanitizeHandleCandidate(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 20);
  return cleaned.length >= 2 ? cleaned : "vibecoder";
}

async function generateUniqueHandle(pool: Pool, baseRaw: string): Promise<string> {
  const base = sanitizeHandleCandidate(baseRaw);
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate =
      attempt === 0
        ? base
        : `${base.slice(0, 15)}${crypto.randomInt(100, 9999)}`;
    const existing = await pool.query(
      "SELECT id FROM users WHERE handle = $1 LIMIT 1",
      [candidate],
    );
    if (existing.rows.length === 0) {
      return candidate;
    }
  }
  return `vibe_${crypto.randomBytes(4).toString("hex")}`;
}

export async function upsertOAuthUser(input: {
  provider: string;
  providerAccountId: string;
  name: string;
  email?: string | null;
  avatarUrl?: string | null;
  preferredHandle?: string | null;
  role?: UserRole;
}): Promise<UserProfile> {
  const pool = await getReadyDb();
  const existing = await pool.query(
    `SELECT id, handle, name, avatar_url, provider, role, bio, created_at
     FROM users
     WHERE provider = $1 AND provider_account_id = $2
     LIMIT 1`,
    [input.provider, input.providerAccountId],
  );

  if (existing.rows.length > 0) {
    const row = existing.rows[0];
    const userId = String(row.id);
    const handle = String(row.handle);
    const effectiveRole = resolveEffectiveRole(
      input.role ?? (row.role ? String(row.role) : "user"),
      handle,
    );
    await pool.query(
      `UPDATE users
       SET name = COALESCE($1, name),
           email = COALESCE($2, email),
           avatar_url = COALESCE($3, avatar_url),
           role = $4
       WHERE id = $5`,
      [
        input.name || null,
        input.email ?? null,
        input.avatarUrl ?? null,
        effectiveRole,
        userId,
      ],
    );
    return {
      id: userId,
      handle,
      name: input.name || String(row.name),
      avatarUrl: input.avatarUrl ?? (row.avatar_url ? String(row.avatar_url) : null),
      provider: String(row.provider),
      role: effectiveRole,
      bio: row.bio ? String(row.bio) : null,
      createdAt: toIsoString(row.created_at),
    };
  }

  const handleSeed =
    input.preferredHandle ||
    (input.email ? input.email.split("@")[0] : "") ||
    input.name ||
    "vibecoder";
  const handle = await generateUniqueHandle(pool, handleSeed);
  const id = `usr_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const effectiveRole = resolveEffectiveRole(input.role ?? "user", handle);

  await pool.query(
    `INSERT INTO users (id, handle, name, email, avatar_url, provider, provider_account_id, role, bio, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      id,
      handle,
      input.name || handle,
      input.email ?? null,
      input.avatarUrl ?? null,
      input.provider,
      input.providerAccountId,
      effectiveRole,
      null,
      now,
    ],
  );

  return {
    id,
    handle,
    name: input.name || handle,
    avatarUrl: input.avatarUrl ?? null,
    provider: input.provider,
    role: effectiveRole,
    bio: null,
    createdAt: now,
  };
}

export async function getUserById(userId: string): Promise<UserProfile | null> {
  const pool = await getReadyDb();
  const res = await pool.query(
    "SELECT id, handle, name, avatar_url, provider, role, bio, created_at FROM users WHERE id = $1 LIMIT 1",
    [userId],
  );
  const row = res.rows[0];
  return row ? mapUserRow(row) : null;
}

export async function setUserRole(
  userIdOrHandle: string,
  role: UserRole,
): Promise<UserProfile | null> {
  const pool = await getReadyDb();
  await pool.query(
    "UPDATE users SET role = $1 WHERE id = $2 OR handle = $2",
    [role, userIdOrHandle],
  );
  const res = await pool.query(
    "SELECT id, handle, name, avatar_url, provider, role, bio, created_at FROM users WHERE id = $1 OR handle = $1 LIMIT 1",
    [userIdOrHandle],
  );
  const row = res.rows[0];
  return row ? mapUserRow(row) : null;
}

export async function getMakerStats(
  authorId: string,
): Promise<{ totalApps: number; totalNetVotes: number }> {
  const pool = await getReadyDb();
  const res = await pool.query(
    `SELECT
       COUNT(*)::int AS total_apps,
       COALESCE(SUM(upvotes_count - downvotes_count), 0)::int AS total_net_votes
     FROM apps
     WHERE author_id = $1`,
    [authorId],
  );
  return {
    totalApps: Number(res.rows[0]?.total_apps ?? 0),
    totalNetVotes: Number(res.rows[0]?.total_net_votes ?? 0),
  };
}

export async function getUserByHandle(handle: string): Promise<UserProfile | null> {
  const pool = await getReadyDb();
  const res = await pool.query(
    "SELECT id, handle, name, avatar_url, provider, role, bio, created_at FROM users WHERE handle = $1 LIMIT 1",
    [handle],
  );
  const row = res.rows[0];
  return row ? mapUserRow(row) : null;
}

function getTimeframeCutoffIso(timeframe?: Timeframe): string | null {
  const now = Date.now();
  if (timeframe === "today") return new Date(now - 24 * 3_600_000).toISOString();
  if (timeframe === "week") return new Date(now - 7 * 24 * 3_600_000).toISOString();
  if (timeframe === "month") return new Date(now - 30 * 24 * 3_600_000).toISOString();
  return null;
}

export async function listAppsPaginated(
  query: FeedQuery = {},
): Promise<PaginatedResult<AppListing>> {
  const pool = await getReadyDb();
  const where: string[] = [];
  const filterArgs: unknown[] = [];

  const pushArg = (val: unknown): string => {
    filterArgs.push(val);
    return `$${filterArgs.length}`;
  };

  if (query.category && query.category !== "all") {
    const p = pushArg(query.category);
    where.push(`a.category = ${p}`);
  }

  if (query.tool && query.tool !== "all") {
    const p = pushArg(JSON.stringify([query.tool]));
    where.push(`a.vibe_tools @> ${p}::jsonb`);
  }

  if (query.authorHandle) {
    const p = pushArg(query.authorHandle);
    where.push(`u.handle = ${p}`);
  }

  const cutoffIso = getTimeframeCutoffIso(query.timeframe);
  if (cutoffIso) {
    const p = pushArg(cutoffIso);
    where.push(`a.created_at >= ${p}::timestamptz`);
  }

  if (query.search && query.search.trim().length > 0) {
    const p = pushArg(`%${query.search.trim()}%`);
    where.push(
      `(a.title ILIKE ${p} OR a.tagline ILIKE ${p} OR a.description ILIKE ${p} OR u.handle ILIKE ${p})`,
    );
  }

  const whereClause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const countRes = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM apps a
     JOIN users u ON u.id = a.author_id
     ${whereClause}`,
    filterArgs,
  );
  const totalItems = Number(countRes.rows[0]?.total ?? 0);

  const requestedSize =
    query.limit && query.limit > 0
      ? query.limit
      : query.pageSize ?? DEFAULT_PAGE_SIZE;
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(requestedSize)));
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const rawPage = Math.max(1, Math.floor(query.page ?? 1));
  const page = Math.min(rawPage, totalPages);
  const offset = (page - 1) * pageSize;

  const sort = query.sort ?? "hot";
  let orderBy = "a.created_at DESC";
  if (sort === "top") {
    orderBy =
      "(a.upvotes_count - a.downvotes_count) DESC, a.upvotes_count DESC, a.created_at DESC";
  } else if (sort === "hot") {
    orderBy = `((CASE WHEN (a.upvotes_count - a.downvotes_count) >= 0 THEN 1.0 ELSE -1.0 END) * POWER(ABS(a.upvotes_count - a.downvotes_count) + 1.0, 1.05) / POWER(GREATEST(0.0, EXTRACT(EPOCH FROM (NOW() - a.created_at)) / 3600.0) + 2.0, 1.5)) DESC, a.created_at DESC`;
  }

  const viewerParam = `$${filterArgs.length + 1}`;
  const limitParam = `$${filterArgs.length + 2}`;
  const offsetParam = `$${filterArgs.length + 3}`;

  const result = await pool.query(
    `SELECT
       a.*,
       u.handle AS author_handle,
       u.name AS author_name,
       u.avatar_url AS author_avatar_url,
       su.handle AS submitted_by_handle,
       su.name AS submitted_by_name,
       su.avatar_url AS submitted_by_avatar_url,
       COALESCE(v.value, 0) AS user_vote
     FROM apps a
     JOIN users u ON u.id = a.author_id
     LEFT JOIN users su ON su.id = a.submitted_by_id
     LEFT JOIN votes v ON v.app_id = a.id AND v.user_id = ${viewerParam}
     ${whereClause}
     ORDER BY ${orderBy}
     LIMIT ${limitParam} OFFSET ${offsetParam}`,
    [...filterArgs, query.viewerUserId ?? null, pageSize, offset],
  );

  const nowMs = Date.now();
  const items = result.rows.map((r) => mapAppRow(r, nowMs));

  return {
    items,
    pagination: {
      page,
      pageSize,
      totalItems,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
}

export async function listApps(query: FeedQuery = {}): Promise<AppListing[]> {
  const res = await listAppsPaginated(query);
  return res.items;
}

export async function getAppBySlugOrId(
  slugOrId: string,
  viewerUserId?: string | null,
): Promise<AppListing | null> {
  const pool = await getReadyDb();
  const res = await pool.query(
    `SELECT
       a.*,
       u.handle AS author_handle,
       u.name AS author_name,
       u.avatar_url AS author_avatar_url,
       su.handle AS submitted_by_handle,
       su.name AS submitted_by_name,
       su.avatar_url AS submitted_by_avatar_url,
       COALESCE(v.value, 0) AS user_vote
     FROM apps a
     JOIN users u ON u.id = a.author_id
     LEFT JOIN users su ON su.id = a.submitted_by_id
     LEFT JOIN votes v ON v.app_id = a.id AND v.user_id = $1
     WHERE a.slug = $2 OR a.id = $2
     LIMIT 1`,
    [viewerUserId ?? null, slugOrId],
  );

  if (res.rows.length === 0) return null;
  return mapAppRow(res.rows[0], Date.now());
}

async function generateUniqueSlug(pool: Pool, title: string): Promise<string> {
  const base = slugifyTitle(title);
  for (let i = 0; i < 12; i++) {
    const candidate =
      i === 0 ? base : `${base}-${crypto.randomBytes(2).toString("hex")}`;
    const existing = await pool.query(
      "SELECT id FROM apps WHERE slug = $1 LIMIT 1",
      [candidate],
    );
    if (existing.rows.length === 0) return candidate;
  }
  return `${base}-${crypto.randomBytes(4).toString("hex")}`;
}

export async function createApp(
  authorId: string,
  input: CreateAppInput,
): Promise<AppListing> {
  const pool = await getReadyDb();
  const id = `app_${crypto.randomUUID()}`;
  const slug = await generateUniqueSlug(pool, input.title);
  const now = new Date().toISOString();

  await withTransaction(async (tx) => {
    await tx.query(
      `INSERT INTO apps (
         id, slug, title, tagline, description, live_url, repo_url,
         category, vibe_tools, prompt_notes, screenshots, author_id, submitted_by_id,
         upvotes_count, downvotes_count, pros_count, cons_count, created_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11::jsonb, $12, $12, 1, 0, 0, 0, $13, $14)`,
      [
        id,
        slug,
        input.title,
        input.tagline,
        input.description,
        input.liveUrl,
        input.repoUrl ?? null,
        input.category,
        JSON.stringify(input.vibeTools),
        input.promptNotes ?? null,
        JSON.stringify(input.screenshots),
        authorId,
        now,
        now,
      ],
    );

    await tx.query(
      "INSERT INTO votes (app_id, user_id, value, created_at) VALUES ($1, $2, 1, $3)",
      [id, authorId, now],
    );
  });

  const created = await getAppBySlugOrId(id, authorId);
  if (!created) {
    throw new Error("Failed to read back created app");
  }
  return created;
}

export async function updateApp(
  appIdOrSlug: string,
  actorId: string,
  input: CreateAppInput,
): Promise<
  | { status: "ok"; app: AppListing }
  | { status: "not_found" }
  | { status: "forbidden" }
> {
  const pool = await getReadyDb();
  const [appRes, actor] = await Promise.all([
    pool.query(
      "SELECT id, author_id FROM apps WHERE id = $1 OR slug = $1 LIMIT 1",
      [appIdOrSlug],
    ),
    getUserById(actorId),
  ]);

  if (appRes.rows.length === 0) {
    return { status: "not_found" };
  }

  const appId = String(appRes.rows[0].id);
  const appAuthorId = String(appRes.rows[0].author_id);
  if (!canEditApp(actor, appAuthorId)) {
    return { status: "forbidden" };
  }

  const now = new Date().toISOString();
  await pool.query(
    `UPDATE apps
     SET title = $1,
         tagline = $2,
         description = $3,
         live_url = $4,
         repo_url = $5,
         category = $6,
         vibe_tools = $7::jsonb,
         prompt_notes = $8,
         screenshots = $9::jsonb,
         updated_at = $10
     WHERE id = $11`,
    [
      input.title,
      input.tagline,
      input.description,
      input.liveUrl,
      input.repoUrl ?? null,
      input.category,
      JSON.stringify(input.vibeTools),
      input.promptNotes ?? null,
      JSON.stringify(input.screenshots),
      now,
      appId,
    ],
  );

  const updated = await getAppBySlugOrId(appId, actorId);
  if (!updated) {
    return { status: "not_found" };
  }
  return { status: "ok", app: updated };
}

export async function deleteApp(
  appIdOrSlug: string,
  actorId: string,
): Promise<"deleted" | "not_found" | "forbidden"> {
  const pool = await getReadyDb();
  const [appRes, actor] = await Promise.all([
    pool.query(
      "SELECT id, author_id FROM apps WHERE id = $1 OR slug = $1 LIMIT 1",
      [appIdOrSlug],
    ),
    getUserById(actorId),
  ]);

  if (appRes.rows.length === 0) return "not_found";

  const appId = String(appRes.rows[0].id);
  const appAuthorId = String(appRes.rows[0].author_id);
  if (!canDeleteApp(actor, appAuthorId)) {
    return "forbidden";
  }

  const res = await pool.query("DELETE FROM apps WHERE id = $1", [appId]);
  return (res.rowCount ?? 0) > 0 ? "deleted" : "not_found";
}

export async function castVote(
  appIdOrSlug: string,
  userId: string,
  value: 1 | -1 | 0,
): Promise<{
  appId: string;
  upvotesCount: number;
  downvotesCount: number;
  netScore: number;
  userVote: 1 | -1 | 0;
} | null> {
  const pool = await getReadyDb();
  const appRes = await pool.query(
    "SELECT id FROM apps WHERE id = $1 OR slug = $1 LIMIT 1",
    [appIdOrSlug],
  );
  if (appRes.rows.length === 0) return null;
  const appId = String(appRes.rows[0].id);

  return withTransaction(async (tx) => {
    if (value === 0) {
      await tx.query("DELETE FROM votes WHERE app_id = $1 AND user_id = $2", [
        appId,
        userId,
      ]);
    } else {
      await tx.query(
        `INSERT INTO votes (app_id, user_id, value, created_at)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (app_id, user_id) DO UPDATE SET value = EXCLUDED.value`,
        [appId, userId, value, new Date().toISOString()],
      );
    }

    await tx.query(
      `UPDATE apps
       SET
         upvotes_count = (SELECT COUNT(*)::int FROM votes WHERE app_id = $1 AND value = 1),
         downvotes_count = (SELECT COUNT(*)::int FROM votes WHERE app_id = $1 AND value = -1)
       WHERE id = $1`,
      [appId],
    );

    const updated = await tx.query(
      "SELECT upvotes_count, downvotes_count FROM apps WHERE id = $1",
      [appId],
    );

    const upvotesCount = Number(updated.rows[0]?.upvotes_count ?? 0);
    const downvotesCount = Number(updated.rows[0]?.downvotes_count ?? 0);

    return {
      appId,
      upvotesCount,
      downvotesCount,
      netScore: upvotesCount - downvotesCount,
      userVote: value,
    };
  });
}

export async function listTopProsAndCons(
  appId: string,
  appAuthorId: string,
  viewerUserId?: string | null,
  limit: number = TOP_POINTS_LIMIT,
): Promise<TopProsConsResult> {
  const pool = await getReadyDb();
  const safeLimit = Math.max(1, Math.min(TOP_POINTS_LIMIT, Math.floor(limit)));

  const queryTopByKind = async (kind: PointKind): Promise<AppPoint[]> => {
    const res = await pool.query(
      `SELECT
         p.id, p.app_id, p.kind, p.body, p.upvotes_count, p.downvotes_count, p.created_at,
         u.id AS author_id, u.handle AS author_handle, u.name AS author_name, u.avatar_url AS author_avatar_url,
         COALESCE(pv.value, 0) AS user_vote
       FROM app_points p
       JOIN users u ON u.id = p.author_id
       LEFT JOIN point_votes pv ON pv.point_id = p.id AND pv.user_id = $1
       WHERE p.app_id = $2 AND p.kind = $3
       ORDER BY (p.upvotes_count - p.downvotes_count) DESC, p.upvotes_count DESC, p.created_at DESC
       LIMIT $4`,
      [viewerUserId ?? null, appId, kind, safeLimit],
    );
    return res.rows.map((r) => mapPointRow(r, appAuthorId));
  };

  const [pros, cons, countsRes] = await Promise.all([
    queryTopByKind("pro"),
    queryTopByKind("con"),
    pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN kind = 'pro' THEN 1 ELSE 0 END), 0)::int AS total_pros,
         COALESCE(SUM(CASE WHEN kind = 'con' THEN 1 ELSE 0 END), 0)::int AS total_cons
       FROM app_points
       WHERE app_id = $1`,
      [appId],
    ),
  ]);

  return {
    pros,
    cons,
    totalProsCount: Number(countsRes.rows[0]?.total_pros ?? 0),
    totalConsCount: Number(countsRes.rows[0]?.total_cons ?? 0),
  };
}

export async function createAppPoint(
  appIdOrSlug: string,
  authorId: string,
  input: CreatePointInput,
): Promise<{ pointId: string; topData: TopProsConsResult } | null> {
  const pool = await getReadyDb();
  const appRes = await pool.query(
    "SELECT id, author_id FROM apps WHERE id = $1 OR slug = $1 LIMIT 1",
    [appIdOrSlug],
  );
  if (appRes.rows.length === 0) return null;

  const appId = String(appRes.rows[0].id);
  const appAuthorId = String(appRes.rows[0].author_id);
  const pointId = `pt_${crypto.randomUUID()}`;
  const now = new Date().toISOString();

  await withTransaction(async (tx) => {
    await tx.query(
      `INSERT INTO app_points (id, app_id, author_id, kind, body, upvotes_count, downvotes_count, created_at)
       VALUES ($1, $2, $3, $4, $5, 1, 0, $6)`,
      [pointId, appId, authorId, input.kind, input.body, now],
    );

    await tx.query(
      "INSERT INTO point_votes (point_id, user_id, value, created_at) VALUES ($1, $2, 1, $3)",
      [pointId, authorId, now],
    );

    await tx.query(
      `UPDATE apps
       SET
         pros_count = (SELECT COUNT(*)::int FROM app_points WHERE app_id = $1 AND kind = 'pro'),
         cons_count = (SELECT COUNT(*)::int FROM app_points WHERE app_id = $1 AND kind = 'con')
       WHERE id = $1`,
      [appId],
    );
  });

  const topData = await listTopProsAndCons(appId, appAuthorId, authorId);
  return { pointId, topData };
}

export async function castPointVote(
  appIdOrSlug: string,
  pointId: string,
  userId: string,
  value: 1 | -1 | 0,
): Promise<{
  point: {
    id: string;
    upvotesCount: number;
    downvotesCount: number;
    netScore: number;
    userVote: 1 | -1 | 0;
  };
  topData: TopProsConsResult;
} | null> {
  const pool = await getReadyDb();
  const ptRes = await pool.query(
    `SELECT p.id, p.app_id, a.author_id AS app_author_id
     FROM app_points p
     JOIN apps a ON a.id = p.app_id
     WHERE p.id = $1 AND (a.id = $2 OR a.slug = $2)
     LIMIT 1`,
    [pointId, appIdOrSlug],
  );
  if (ptRes.rows.length === 0) return null;

  const appId = String(ptRes.rows[0].app_id);
  const appAuthorId = String(ptRes.rows[0].app_author_id);

  const counts = await withTransaction(async (tx) => {
    if (value === 0) {
      await tx.query(
        "DELETE FROM point_votes WHERE point_id = $1 AND user_id = $2",
        [pointId, userId],
      );
    } else {
      await tx.query(
        `INSERT INTO point_votes (point_id, user_id, value, created_at)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (point_id, user_id) DO UPDATE SET value = EXCLUDED.value`,
        [pointId, userId, value, new Date().toISOString()],
      );
    }

    await tx.query(
      `UPDATE app_points
       SET
         upvotes_count = (SELECT COUNT(*)::int FROM point_votes WHERE point_id = $1 AND value = 1),
         downvotes_count = (SELECT COUNT(*)::int FROM point_votes WHERE point_id = $1 AND value = -1)
       WHERE id = $1`,
      [pointId],
    );

    const updated = await tx.query(
      "SELECT upvotes_count, downvotes_count FROM app_points WHERE id = $1",
      [pointId],
    );

    return {
      upvotesCount: Number(updated.rows[0]?.upvotes_count ?? 0),
      downvotesCount: Number(updated.rows[0]?.downvotes_count ?? 0),
    };
  });

  const topData = await listTopProsAndCons(appId, appAuthorId, userId);

  return {
    point: {
      id: pointId,
      upvotesCount: counts.upvotesCount,
      downvotesCount: counts.downvotesCount,
      netScore: counts.upvotesCount - counts.downvotesCount,
      userVote: value,
    },
    topData,
  };
}

export async function deleteAppPoint(
  appIdOrSlug: string,
  pointId: string,
  actorId: string,
): Promise<TopProsConsResult | null> {
  const pool = await getReadyDb();
  const [ptRes, actor] = await Promise.all([
    pool.query(
      `SELECT p.id, p.app_id, p.author_id, a.author_id AS app_author_id
       FROM app_points p
       JOIN apps a ON a.id = p.app_id
       WHERE p.id = $1 AND (a.id = $2 OR a.slug = $2)
       LIMIT 1`,
      [pointId, appIdOrSlug],
    ),
    getUserById(actorId),
  ]);
  if (ptRes.rows.length === 0) return null;

  const appId = String(ptRes.rows[0].app_id);
  const pointAuthorId = String(ptRes.rows[0].author_id);
  const appAuthorId = String(ptRes.rows[0].app_author_id);

  if (!canDeletePoint(actor, pointAuthorId, appAuthorId)) {
    return null;
  }

  await withTransaction(async (tx) => {
    await tx.query("DELETE FROM app_points WHERE id = $1", [pointId]);
    await tx.query(
      `UPDATE apps
       SET
         pros_count = (SELECT COUNT(*)::int FROM app_points WHERE app_id = $1 AND kind = 'pro'),
         cons_count = (SELECT COUNT(*)::int FROM app_points WHERE app_id = $1 AND kind = 'con')
       WHERE id = $1`,
      [appId],
    );
  });

  return listTopProsAndCons(appId, appAuthorId, actorId);
}

function mapClaimRow(row: QueryResultRow): AppClaim {
  return {
    id: String(row.id),
    appId: String(row.app_id),
    claimant: {
      id: String(row.claimant_id),
      handle: String(row.claimant_handle),
      name: String(row.claimant_name),
      avatarUrl: row.claimant_avatar_url ? String(row.claimant_avatar_url) : null,
    },
    method: String(row.method) as ClaimMethod,
    verificationToken: row.verification_token ? String(row.verification_token) : null,
    proofNote: row.proof_note ? String(row.proof_note) : null,
    status: String(row.status) as ClaimStatus,
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    createdAt: toIsoString(row.created_at),
    resolvedAt: row.resolved_at ? toIsoString(row.resolved_at) : null,
  };
}

export async function listClaimsForApp(
  appIdOrSlug: string,
  viewerId?: string | null,
): Promise<AppClaim[]> {
  if (!viewerId) return [];
  const pool = await getReadyDb();
  const [appRes, viewer] = await Promise.all([
    pool.query("SELECT id FROM apps WHERE id = $1 OR slug = $1 LIMIT 1", [
      appIdOrSlug,
    ]),
    getUserById(viewerId),
  ]);

  if (appRes.rows.length === 0 || !viewer) return [];
  const appId = String(appRes.rows[0].id);
  const viewerIsAdmin = isAdmin(viewer);

  const res = await pool.query(
    `SELECT
       c.*,
       u.handle AS claimant_handle,
       u.name AS claimant_name,
       u.avatar_url AS claimant_avatar_url
     FROM app_claims c
     JOIN users u ON u.id = c.claimant_id
     WHERE c.app_id = $1
       ${viewerIsAdmin ? "" : "AND c.claimant_id = $2"}
     ORDER BY
       CASE WHEN c.status = 'pending' THEN 0 ELSE 1 END,
       c.created_at DESC`,
    viewerIsAdmin ? [appId] : [appId, viewer.id],
  );

  return res.rows.map(mapClaimRow);
}

export async function createAppClaim(
  appIdOrSlug: string,
  claimantId: string,
  input: CreateClaimInput,
): Promise<
  | { status: "not_found" }
  | { status: "already_author" }
  | { status: "already_claimed" }
  | { status: "conflict"; error: string }
  | { status: "forbidden"; error: string }
  | { status: "approved"; claim: AppClaim; app: AppListing }
  | { status: "pending"; claim: AppClaim }
> {
  const pool = await getReadyDb();
  const claimant = await getUserById(claimantId);
  if (!claimant) return { status: "not_found" };

  const txResult = await withTransaction(async (tx) => {
    const appRes = await tx.query(
      `SELECT id, author_id, repo_url, live_url, claimed_at
       FROM apps
       WHERE id = $1 OR slug = $1
       LIMIT 1
       FOR UPDATE`,
      [appIdOrSlug],
    );
    if (appRes.rows.length === 0) return { status: "not_found" as const };

    const appRow = appRes.rows[0];
    const appId = String(appRow.id);
    const currentAuthorId = String(appRow.author_id);
    const repoUrl = appRow.repo_url ? String(appRow.repo_url) : null;
    const isAlreadyClaimed = appRow.claimed_at !== null && appRow.claimed_at !== undefined;

    if (currentAuthorId === claimantId) {
      return { status: "already_author" as const };
    }

    if (isAlreadyClaimed && input.method !== "manual") {
      return { status: "already_claimed" as const };
    }

    const existingPending = await tx.query(
      "SELECT id FROM app_claims WHERE app_id = $1 AND claimant_id = $2 AND status = 'pending' LIMIT 1",
      [appId, claimantId],
    );
    if (existingPending.rows.length > 0) {
      return {
        status: "conflict" as const,
        error: "You already have a pending claim for this app. Complete or cancel it first.",
      };
    }

    const claimId = `clm_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    if (input.method === "github_owner") {
      if (!canAutoApproveGitHubClaim(claimant, repoUrl)) {
        return {
          status: "forbidden" as const,
          error:
            claimant.provider !== "github"
              ? "Sign in with GitHub to use instant repository owner verification."
              : !repoUrl
                ? "This app does not have a GitHub repository URL."
                : "Your GitHub handle does not match the repository owner. Try Live URL verification or manual review.",
        };
      }

      await tx.query(
        `INSERT INTO app_claims (
           id, app_id, claimant_id, method, status, created_at, resolved_at
         ) VALUES ($1, $2, $3, 'github_owner', 'approved', $4, $4)`,
        [claimId, appId, claimantId, now],
      );

      await tx.query(
        `UPDATE app_claims
         SET status = 'rejected',
             rejection_reason = 'App ownership was verified by another claim.',
             resolved_at = $2
         WHERE app_id = $1 AND status = 'pending'`,
        [appId, now],
      );

      await tx.query(
        "UPDATE apps SET author_id = $1, claimed_at = $2, updated_at = $2 WHERE id = $3",
        [claimantId, now, appId],
      );

      return { status: "approved" as const, claimId, appId };
    }

    const verificationToken =
      input.method === "well_known" || input.method === "meta_tag"
        ? `vibedrop-${crypto.randomBytes(16).toString("hex")}`
        : null;

    await tx.query(
      `INSERT INTO app_claims (
         id, app_id, claimant_id, method, verification_token, proof_note, status, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7)`,
      [
        claimId,
        appId,
        claimantId,
        input.method,
        verificationToken,
        input.proofNote ?? null,
        now,
      ],
    );

    return { status: "pending" as const, claimId };
  });

  if (
    txResult.status === "not_found" ||
    txResult.status === "already_author" ||
    txResult.status === "already_claimed" ||
    txResult.status === "conflict" ||
    txResult.status === "forbidden"
  ) {
    return txResult;
  }

  const claimRes = await pool.query(
    `SELECT
       c.*,
       u.handle AS claimant_handle,
       u.name AS claimant_name,
       u.avatar_url AS claimant_avatar_url
     FROM app_claims c
     JOIN users u ON u.id = c.claimant_id
     WHERE c.id = $1
     LIMIT 1`,
    [txResult.claimId],
  );
  const claim = mapClaimRow(claimRes.rows[0]);

  if (txResult.status === "approved") {
    const app = await getAppBySlugOrId(txResult.appId, claimantId);
    if (!app) {
      throw new Error("Failed to read back claimed app");
    }
    return { status: "approved", claim, app };
  }

  return { status: "pending", claim };
}

export async function verifyLiveClaim(
  appIdOrSlug: string,
  claimId: string,
  actorId: string,
): Promise<
  | { status: "not_found" }
  | { status: "forbidden"; error: string }
  | { status: "already_claimed" }
  | { status: "verification_failed"; reason: string }
  | { status: "approved"; claim: AppClaim; app: AppListing }
> {
  const pool = await getReadyDb();
  const res = await pool.query(
    `SELECT
       c.id, c.app_id, c.claimant_id, c.method, c.verification_token, c.status,
       a.live_url, a.claimed_at
     FROM app_claims c
     JOIN apps a ON a.id = c.app_id
     WHERE c.id = $1 AND (a.id = $2 OR a.slug = $2)
     LIMIT 1`,
    [claimId, appIdOrSlug],
  );

  if (res.rows.length === 0) return { status: "not_found" };
  const row = res.rows[0];

  if (String(row.claimant_id) !== actorId) {
    return { status: "forbidden", error: "Only the claimant can verify this claim." };
  }
  if (String(row.status) !== "pending") {
    return { status: "forbidden", error: "This claim is no longer pending." };
  }
  const method = String(row.method);
  if (method !== "well_known" && method !== "meta_tag") {
    return { status: "forbidden", error: "This claim method does not support live URL verification." };
  }
  if (row.claimed_at !== null && row.claimed_at !== undefined) {
    return { status: "already_claimed" };
  }

  const token = row.verification_token ? String(row.verification_token) : "";
  if (!token) {
    return { status: "verification_failed", reason: "Missing verification token." };
  }

  const check = await verifyLiveUrlClaim(String(row.live_url), method, token);
  if (!check.verified) {
    return {
      status: "verification_failed",
      reason: check.reason || "Verification token was not found.",
    };
  }

  const appId = String(row.app_id);
  const now = new Date().toISOString();

  const lockedStatus = await withTransaction(async (tx) => {
    const appLock = await tx.query(
      "SELECT claimed_at FROM apps WHERE id = $1 FOR UPDATE",
      [appId],
    );
    if (appLock.rows.length === 0) return "not_found" as const;
    if (appLock.rows[0].claimed_at !== null && appLock.rows[0].claimed_at !== undefined) {
      return "already_claimed" as const;
    }

    const claimLock = await tx.query(
      "SELECT status FROM app_claims WHERE id = $1 FOR UPDATE",
      [claimId],
    );
    if (claimLock.rows.length === 0 || String(claimLock.rows[0].status) !== "pending") {
      return "not_found" as const;
    }

    await tx.query(
      "UPDATE app_claims SET status = 'approved', resolved_at = $1 WHERE id = $2",
      [now, claimId],
    );
    await tx.query(
      `UPDATE app_claims
       SET status = 'rejected',
           rejection_reason = 'App ownership was verified by another claim.',
           resolved_at = $2
       WHERE app_id = $1 AND id <> $3 AND status = 'pending'`,
      [appId, now, claimId],
    );
    await tx.query(
      "UPDATE apps SET author_id = $1, claimed_at = $2, updated_at = $2 WHERE id = $3",
      [actorId, now, appId],
    );
    return "approved" as const;
  });

  if (lockedStatus === "not_found") return { status: "not_found" };
  if (lockedStatus === "already_claimed") return { status: "already_claimed" };

  const [claimRes, app] = await Promise.all([
    pool.query(
      `SELECT
         c.*,
         u.handle AS claimant_handle,
         u.name AS claimant_name,
         u.avatar_url AS claimant_avatar_url
       FROM app_claims c
       JOIN users u ON u.id = c.claimant_id
       WHERE c.id = $1
       LIMIT 1`,
      [claimId],
    ),
    getAppBySlugOrId(appId, actorId),
  ]);

  if (!app || claimRes.rows.length === 0) {
    throw new Error("Failed to read back verified claim");
  }

  return { status: "approved", claim: mapClaimRow(claimRes.rows[0]), app };
}

export async function reviewAppClaim(
  appIdOrSlug: string,
  claimId: string,
  adminActorId: string,
  input: ReviewClaimInput,
): Promise<
  | { status: "not_found" }
  | { status: "forbidden" }
  | { status: "conflict"; error: string }
  | { status: "ok"; claim: AppClaim; app: AppListing }
> {
  const pool = await getReadyDb();
  const actor = await getUserById(adminActorId);
  if (!isAdmin(actor)) {
    return { status: "forbidden" };
  }

  const txResult = await withTransaction(async (tx) => {
    const res = await tx.query(
      `SELECT c.id, c.app_id, c.claimant_id, c.status
       FROM app_claims c
       JOIN apps a ON a.id = c.app_id
       WHERE c.id = $1 AND (a.id = $2 OR a.slug = $2)
       LIMIT 1
       FOR UPDATE OF c`,
      [claimId, appIdOrSlug],
    );

    if (res.rows.length === 0) return { status: "not_found" as const };
    const row = res.rows[0];
    if (String(row.status) !== "pending") {
      return {
        status: "conflict" as const,
        error: "Only pending claims can be reviewed.",
      };
    }

    const appId = String(row.app_id);
    const claimantId = String(row.claimant_id);
    const now = new Date().toISOString();

    if (input.decision === "approve") {
      await tx.query(
        `UPDATE app_claims
         SET status = 'approved', reviewed_by_id = $1, resolved_at = $2
         WHERE id = $3`,
        [adminActorId, now, claimId],
      );
      await tx.query(
        `UPDATE app_claims
         SET status = 'rejected',
             rejection_reason = 'Another claim for this app was approved.',
             reviewed_by_id = $1,
             resolved_at = $2
         WHERE app_id = $3 AND id <> $4 AND status = 'pending'`,
        [adminActorId, now, appId, claimId],
      );
      await tx.query(
        "UPDATE apps SET author_id = $1, claimed_at = $2, updated_at = $2 WHERE id = $3",
        [claimantId, now, appId],
      );
    } else {
      await tx.query(
        `UPDATE app_claims
         SET status = 'rejected',
             reviewed_by_id = $1,
             rejection_reason = $2,
             resolved_at = $3
         WHERE id = $4`,
        [adminActorId, input.rejectionReason ?? null, now, claimId],
      );
    }

    return { status: "ok" as const, appId };
  });

  if (txResult.status !== "ok") return txResult;

  const [claimRes, app] = await Promise.all([
    pool.query(
      `SELECT
         c.*,
         u.handle AS claimant_handle,
         u.name AS claimant_name,
         u.avatar_url AS claimant_avatar_url
       FROM app_claims c
       JOIN users u ON u.id = c.claimant_id
       WHERE c.id = $1
       LIMIT 1`,
      [claimId],
    ),
    getAppBySlugOrId(txResult.appId, adminActorId),
  ]);

  if (!app || claimRes.rows.length === 0) {
    throw new Error("Failed to read back reviewed claim");
  }

  return { status: "ok", claim: mapClaimRow(claimRes.rows[0]), app };
}

export async function cancelPendingClaim(
  appIdOrSlug: string,
  claimId: string,
  actorId: string,
): Promise<"deleted" | "not_found" | "forbidden"> {
  const pool = await getReadyDb();
  const res = await pool.query(
    `SELECT c.id, c.claimant_id, c.status
     FROM app_claims c
     JOIN apps a ON a.id = c.app_id
     WHERE c.id = $1 AND (a.id = $2 OR a.slug = $2)
     LIMIT 1`,
    [claimId, appIdOrSlug],
  );
  if (res.rows.length === 0) return "not_found";
  const row = res.rows[0];
  if (String(row.claimant_id) !== actorId || String(row.status) !== "pending") {
    return "forbidden";
  }

  await pool.query("DELETE FROM app_claims WHERE id = $1", [claimId]);
  return "deleted";
}

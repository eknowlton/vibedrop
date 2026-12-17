import crypto from "node:crypto";
import type { Client, Row } from "@libsql/client";
import {
  computeHotScore,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  slugifyTitle,
  TOP_POINTS_LIMIT,
  type AppCategory,
  type PointKind,
  type Timeframe,
  type VibeTool,
} from "./constants";
import { ensureDbSchema } from "./db";
import {
  canDeleteApp,
  canDeletePoint,
  canEditApp,
  resolveEffectiveRole,
} from "./permissions";
import { ensureSeedData } from "./seed";
import type {
  AppListing,
  AppPoint,
  FeedQuery,
  PaginatedResult,
  TopProsConsResult,
  UserProfile,
  UserRole,
} from "./types";
import type { CreateAppInput, CreatePointInput } from "./validation";

async function getReadyDb(): Promise<Client> {
  const client = await ensureDbSchema();
  await ensureSeedData(client);
  return client;
}

function parseJsonArray<T>(raw: unknown, fallback: T[] = []): T[] {
  if (typeof raw !== "string") return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function mapAppRow(row: Row, nowMs: number): AppListing {
  const upvotesCount = Number(row.upvotes_count ?? 0);
  const downvotesCount = Number(row.downvotes_count ?? 0);
  const createdAt = String(row.created_at);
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
    upvotesCount,
    downvotesCount,
    netScore: upvotesCount - downvotesCount,
    prosCount: Number(row.pros_count ?? 0),
    consCount: Number(row.cons_count ?? 0),
    userVote,
    hotScore: computeHotScore(upvotesCount, downvotesCount, createdAt, nowMs),
    createdAt,
    updatedAt: String(row.updated_at),
  };
}

function mapPointRow(row: Row, appAuthorId: string): AppPoint {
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
    createdAt: String(row.created_at),
    author: {
      id: authorId,
      handle: String(row.author_handle),
      name: String(row.author_name),
      avatarUrl: row.author_avatar_url ? String(row.author_avatar_url) : null,
    },
  };
}

function sanitizeHandleCandidate(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 20);
  return cleaned.length >= 2 ? cleaned : "vibecoder";
}

async function generateUniqueHandle(client: Client, baseRaw: string): Promise<string> {
  const base = sanitizeHandleCandidate(baseRaw);
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate =
      attempt === 0
        ? base
        : `${base.slice(0, 15)}${crypto.randomInt(100, 9999)}`;
    const existing = await client.execute({
      sql: "SELECT id FROM users WHERE handle = ? LIMIT 1",
      args: [candidate],
    });
    if (existing.rows.length === 0) {
      return candidate;
    }
  }
  return `vibe_${crypto.randomBytes(4).toString("hex")}`;
}

function mapUserRow(row: Row): UserProfile {
  const handle = String(row.handle);
  return {
    id: String(row.id),
    handle,
    name: String(row.name),
    avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
    provider: String(row.provider),
    role: resolveEffectiveRole(row.role ? String(row.role) : null, handle),
    bio: row.bio ? String(row.bio) : null,
    createdAt: String(row.created_at),
  };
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
  const client = await getReadyDb();
  const existing = await client.execute({
    sql: `SELECT id, handle, name, avatar_url, provider, role, bio, created_at
          FROM users
          WHERE provider = ? AND provider_account_id = ?
          LIMIT 1`,
    args: [input.provider, input.providerAccountId],
  });

  if (existing.rows.length > 0) {
    const row = existing.rows[0];
    const userId = String(row.id);
    const handle = String(row.handle);
    const effectiveRole = resolveEffectiveRole(
      input.role ?? (row.role ? String(row.role) : "user"),
      handle,
    );
    await client.execute({
      sql: `UPDATE users
            SET name = COALESCE(?, name),
                email = COALESCE(?, email),
                avatar_url = COALESCE(?, avatar_url),
                role = ?
            WHERE id = ?`,
      args: [
        input.name || null,
        input.email ?? null,
        input.avatarUrl ?? null,
        effectiveRole,
        userId,
      ],
    });
    return {
      id: userId,
      handle,
      name: input.name || String(row.name),
      avatarUrl: input.avatarUrl ?? (row.avatar_url ? String(row.avatar_url) : null),
      provider: String(row.provider),
      role: effectiveRole,
      bio: row.bio ? String(row.bio) : null,
      createdAt: String(row.created_at),
    };
  }

  const handleSeed =
    input.preferredHandle ||
    (input.email ? input.email.split("@")[0] : "") ||
    input.name ||
    "vibecoder";
  const handle = await generateUniqueHandle(client, handleSeed);
  const id = `usr_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const effectiveRole = resolveEffectiveRole(input.role ?? "user", handle);

  await client.execute({
    sql: `INSERT INTO users (id, handle, name, email, avatar_url, provider, provider_account_id, role, bio, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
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
  });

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
  const client = await getReadyDb();
  const res = await client.execute({
    sql: "SELECT id, handle, name, avatar_url, provider, role, bio, created_at FROM users WHERE id = ? LIMIT 1",
    args: [userId],
  });
  const row = res.rows[0];
  if (!row) return null;
  return mapUserRow(row);
}

export async function setUserRole(
  userIdOrHandle: string,
  role: UserRole,
): Promise<UserProfile | null> {
  const client = await getReadyDb();
  await client.execute({
    sql: "UPDATE users SET role = ? WHERE id = ? OR handle = ?",
    args: [role, userIdOrHandle, userIdOrHandle],
  });
  const res = await client.execute({
    sql: "SELECT id, handle, name, avatar_url, provider, role, bio, created_at FROM users WHERE id = ? OR handle = ? LIMIT 1",
    args: [userIdOrHandle, userIdOrHandle],
  });
  const row = res.rows[0];
  return row ? mapUserRow(row) : null;
}

export async function getMakerStats(
  authorId: string,
): Promise<{ totalApps: number; totalNetVotes: number }> {
  const client = await getReadyDb();
  const res = await client.execute({
    sql: `
      SELECT
        COUNT(*) AS total_apps,
        COALESCE(SUM(upvotes_count - downvotes_count), 0) AS total_net_votes
      FROM apps
      WHERE author_id = ?
    `,
    args: [authorId],
  });
  return {
    totalApps: Number(res.rows[0]?.total_apps ?? 0),
    totalNetVotes: Number(res.rows[0]?.total_net_votes ?? 0),
  };
}

export async function getUserByHandle(handle: string): Promise<UserProfile | null> {
  const client = await getReadyDb();
  const res = await client.execute({
    sql: "SELECT id, handle, name, avatar_url, provider, role, bio, created_at FROM users WHERE handle = ? LIMIT 1",
    args: [handle],
  });
  const row = res.rows[0];
  if (!row) return null;
  return mapUserRow(row);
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
  const client = await getReadyDb();
  const where: string[] = [];
  const filterArgs: (string | number | null)[] = [];

  if (query.category && query.category !== "all") {
    where.push("a.category = ?");
    filterArgs.push(query.category);
  }

  if (query.tool && query.tool !== "all") {
    where.push("EXISTS (SELECT 1 FROM json_each(a.vibe_tools) jt WHERE jt.value = ?)");
    filterArgs.push(query.tool);
  }

  if (query.authorHandle) {
    where.push("u.handle = ?");
    filterArgs.push(query.authorHandle);
  }

  const cutoffIso = getTimeframeCutoffIso(query.timeframe);
  if (cutoffIso) {
    where.push("a.created_at >= ?");
    filterArgs.push(cutoffIso);
  }

  if (query.search && query.search.trim().length > 0) {
    const q = `%${query.search.trim().toLowerCase()}%`;
    where.push(
      "(LOWER(a.title) LIKE ? OR LOWER(a.tagline) LIKE ? OR LOWER(a.description) LIKE ? OR LOWER(u.handle) LIKE ?)",
    );
    filterArgs.push(q, q, q, q);
  }

  const whereClause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const countRes = await client.execute({
    sql: `
      SELECT COUNT(*) AS total
      FROM apps a
      JOIN users u ON u.id = a.author_id
      ${whereClause}
    `,
    args: filterArgs,
  });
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
    orderBy = `((CASE WHEN (a.upvotes_count - a.downvotes_count) >= 0 THEN 1.0 ELSE -1.0 END) * POWER(ABS(a.upvotes_count - a.downvotes_count) + 1.0, 1.05) / POWER(MAX(0.0, (julianday('now') - julianday(a.created_at)) * 24.0) + 2.0, 1.5)) DESC, a.created_at DESC`;
  }

  const sql = `
    SELECT
      a.*,
      u.handle AS author_handle,
      u.name AS author_name,
      u.avatar_url AS author_avatar_url,
      COALESCE(v.value, 0) AS user_vote
    FROM apps a
    JOIN users u ON u.id = a.author_id
    LEFT JOIN votes v ON v.app_id = a.id AND v.user_id = ?
    ${whereClause}
    ORDER BY ${orderBy}
    LIMIT ? OFFSET ?
  `;

  const result = await client.execute({
    sql,
    args: [query.viewerUserId ?? null, ...filterArgs, pageSize, offset],
  });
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
  const client = await getReadyDb();
  const res = await client.execute({
    sql: `
      SELECT
        a.*,
        u.handle AS author_handle,
        u.name AS author_name,
        u.avatar_url AS author_avatar_url,
        COALESCE(v.value, 0) AS user_vote
      FROM apps a
      JOIN users u ON u.id = a.author_id
      LEFT JOIN votes v ON v.app_id = a.id AND v.user_id = ?
      WHERE a.slug = ? OR a.id = ?
      LIMIT 1
    `,
    args: [viewerUserId ?? null, slugOrId, slugOrId],
  });

  if (res.rows.length === 0) return null;
  return mapAppRow(res.rows[0], Date.now());
}

async function generateUniqueSlug(client: Client, title: string): Promise<string> {
  const base = slugifyTitle(title);
  for (let i = 0; i < 12; i++) {
    const candidate =
      i === 0 ? base : `${base}-${crypto.randomBytes(2).toString("hex")}`;
    const existing = await client.execute({
      sql: "SELECT id FROM apps WHERE slug = ? LIMIT 1",
      args: [candidate],
    });
    if (existing.rows.length === 0) return candidate;
  }
  return `${base}-${crypto.randomBytes(4).toString("hex")}`;
}

export async function createApp(
  authorId: string,
  input: CreateAppInput,
): Promise<AppListing> {
  const client = await getReadyDb();
  const id = `app_${crypto.randomUUID()}`;
  const slug = await generateUniqueSlug(client, input.title);
  const now = new Date().toISOString();

  await client.execute({
    sql: `INSERT INTO apps (
            id, slug, title, tagline, description, live_url, repo_url,
            category, vibe_tools, prompt_notes, screenshots, author_id,
            upvotes_count, downvotes_count, pros_count, cons_count, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 0, 0, ?, ?)`,
    args: [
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
  });

  await client.execute({
    sql: "INSERT INTO votes (app_id, user_id, value, created_at) VALUES (?, ?, 1, ?)",
    args: [id, authorId, now],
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
  const client = await getReadyDb();
  const [appRes, actor] = await Promise.all([
    client.execute({
      sql: "SELECT id, author_id FROM apps WHERE id = ? OR slug = ? LIMIT 1",
      args: [appIdOrSlug, appIdOrSlug],
    }),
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
  await client.execute({
    sql: `UPDATE apps
          SET title = ?,
              tagline = ?,
              description = ?,
              live_url = ?,
              repo_url = ?,
              category = ?,
              vibe_tools = ?,
              prompt_notes = ?,
              screenshots = ?,
              updated_at = ?
          WHERE id = ?`,
    args: [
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
  });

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
  const client = await getReadyDb();
  const [appRes, actor] = await Promise.all([
    client.execute({
      sql: "SELECT id, author_id FROM apps WHERE id = ? OR slug = ? LIMIT 1",
      args: [appIdOrSlug, appIdOrSlug],
    }),
    getUserById(actorId),
  ]);

  if (appRes.rows.length === 0) return "not_found";

  const appId = String(appRes.rows[0].id);
  const appAuthorId = String(appRes.rows[0].author_id);
  if (!canDeleteApp(actor, appAuthorId)) {
    return "forbidden";
  }

  const res = await client.execute({
    sql: "DELETE FROM apps WHERE id = ?",
    args: [appId],
  });
  return res.rowsAffected > 0 ? "deleted" : "not_found";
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
  const client = await getReadyDb();
  const appRes = await client.execute({
    sql: "SELECT id FROM apps WHERE id = ? OR slug = ? LIMIT 1",
    args: [appIdOrSlug, appIdOrSlug],
  });
  if (appRes.rows.length === 0) return null;
  const appId = String(appRes.rows[0].id);

  const tx = await client.transaction("write");
  try {
    if (value === 0) {
      await tx.execute({
        sql: "DELETE FROM votes WHERE app_id = ? AND user_id = ?",
        args: [appId, userId],
      });
    } else {
      await tx.execute({
        sql: `INSERT INTO votes (app_id, user_id, value, created_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(app_id, user_id) DO UPDATE SET value = excluded.value`,
        args: [appId, userId, value, new Date().toISOString()],
      });
    }

    await tx.execute({
      sql: `UPDATE apps
            SET
              upvotes_count = (SELECT COUNT(*) FROM votes WHERE app_id = ? AND value = 1),
              downvotes_count = (SELECT COUNT(*) FROM votes WHERE app_id = ? AND value = -1)
            WHERE id = ?`,
      args: [appId, appId, appId],
    });

    const updated = await tx.execute({
      sql: "SELECT upvotes_count, downvotes_count FROM apps WHERE id = ?",
      args: [appId],
    });
    await tx.commit();

    const upvotesCount = Number(updated.rows[0]?.upvotes_count ?? 0);
    const downvotesCount = Number(updated.rows[0]?.downvotes_count ?? 0);

    return {
      appId,
      upvotesCount,
      downvotesCount,
      netScore: upvotesCount - downvotesCount,
      userVote: value,
    };
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

export async function listTopProsAndCons(
  appId: string,
  appAuthorId: string,
  viewerUserId?: string | null,
  limit: number = TOP_POINTS_LIMIT,
): Promise<TopProsConsResult> {
  const client = await getReadyDb();
  const safeLimit = Math.max(1, Math.min(TOP_POINTS_LIMIT, Math.floor(limit)));

  const queryTopByKind = async (kind: PointKind): Promise<AppPoint[]> => {
    const res = await client.execute({
      sql: `
        SELECT
          p.id, p.app_id, p.kind, p.body, p.upvotes_count, p.downvotes_count, p.created_at,
          u.id AS author_id, u.handle AS author_handle, u.name AS author_name, u.avatar_url AS author_avatar_url,
          COALESCE(pv.value, 0) AS user_vote
        FROM app_points p
        JOIN users u ON u.id = p.author_id
        LEFT JOIN point_votes pv ON pv.point_id = p.id AND pv.user_id = ?
        WHERE p.app_id = ? AND p.kind = ?
        ORDER BY (p.upvotes_count - p.downvotes_count) DESC, p.upvotes_count DESC, p.created_at DESC
        LIMIT ?
      `,
      args: [viewerUserId ?? null, appId, kind, safeLimit],
    });
    return res.rows.map((r) => mapPointRow(r, appAuthorId));
  };

  const [pros, cons, countsRes] = await Promise.all([
    queryTopByKind("pro"),
    queryTopByKind("con"),
    client.execute({
      sql: `
        SELECT
          SUM(CASE WHEN kind = 'pro' THEN 1 ELSE 0 END) AS total_pros,
          SUM(CASE WHEN kind = 'con' THEN 1 ELSE 0 END) AS total_cons
        FROM app_points
        WHERE app_id = ?
      `,
      args: [appId],
    }),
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
  const client = await getReadyDb();
  const appRes = await client.execute({
    sql: "SELECT id, author_id FROM apps WHERE id = ? OR slug = ? LIMIT 1",
    args: [appIdOrSlug, appIdOrSlug],
  });
  if (appRes.rows.length === 0) return null;

  const appId = String(appRes.rows[0].id);
  const appAuthorId = String(appRes.rows[0].author_id);
  const pointId = `pt_${crypto.randomUUID()}`;
  const now = new Date().toISOString();

  const tx = await client.transaction("write");
  try {
    await tx.execute({
      sql: `INSERT INTO app_points (id, app_id, author_id, kind, body, upvotes_count, downvotes_count, created_at)
            VALUES (?, ?, ?, ?, ?, 1, 0, ?)`,
      args: [pointId, appId, authorId, input.kind, input.body, now],
    });

    await tx.execute({
      sql: "INSERT INTO point_votes (point_id, user_id, value, created_at) VALUES (?, ?, 1, ?)",
      args: [pointId, authorId, now],
    });

    await tx.execute({
      sql: `UPDATE apps
            SET
              pros_count = (SELECT COUNT(*) FROM app_points WHERE app_id = ? AND kind = 'pro'),
              cons_count = (SELECT COUNT(*) FROM app_points WHERE app_id = ? AND kind = 'con')
            WHERE id = ?`,
      args: [appId, appId, appId],
    });

    await tx.commit();
  } catch (err) {
    await tx.rollback();
    throw err;
  }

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
  const client = await getReadyDb();
  const ptRes = await client.execute({
    sql: `
      SELECT p.id, p.app_id, a.author_id AS app_author_id
      FROM app_points p
      JOIN apps a ON a.id = p.app_id
      WHERE p.id = ? AND (a.id = ? OR a.slug = ?)
      LIMIT 1
    `,
    args: [pointId, appIdOrSlug, appIdOrSlug],
  });
  if (ptRes.rows.length === 0) return null;

  const appId = String(ptRes.rows[0].app_id);
  const appAuthorId = String(ptRes.rows[0].app_author_id);

  const tx = await client.transaction("write");
  try {
    if (value === 0) {
      await tx.execute({
        sql: "DELETE FROM point_votes WHERE point_id = ? AND user_id = ?",
        args: [pointId, userId],
      });
    } else {
      await tx.execute({
        sql: `INSERT INTO point_votes (point_id, user_id, value, created_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(point_id, user_id) DO UPDATE SET value = excluded.value`,
        args: [pointId, userId, value, new Date().toISOString()],
      });
    }

    await tx.execute({
      sql: `UPDATE app_points
            SET
              upvotes_count = (SELECT COUNT(*) FROM point_votes WHERE point_id = ? AND value = 1),
              downvotes_count = (SELECT COUNT(*) FROM point_votes WHERE point_id = ? AND value = -1)
            WHERE id = ?`,
      args: [pointId, pointId, pointId],
    });

    const updated = await tx.execute({
      sql: "SELECT upvotes_count, downvotes_count FROM app_points WHERE id = ?",
      args: [pointId],
    });
    await tx.commit();

    const upvotesCount = Number(updated.rows[0]?.upvotes_count ?? 0);
    const downvotesCount = Number(updated.rows[0]?.downvotes_count ?? 0);
    const topData = await listTopProsAndCons(appId, appAuthorId, userId);

    return {
      point: {
        id: pointId,
        upvotesCount,
        downvotesCount,
        netScore: upvotesCount - downvotesCount,
        userVote: value,
      },
      topData,
    };
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

export async function deleteAppPoint(
  appIdOrSlug: string,
  pointId: string,
  actorId: string,
): Promise<TopProsConsResult | null> {
  const client = await getReadyDb();
  const [ptRes, actor] = await Promise.all([
    client.execute({
      sql: `
        SELECT p.id, p.app_id, p.author_id, a.author_id AS app_author_id
        FROM app_points p
        JOIN apps a ON a.id = p.app_id
        WHERE p.id = ? AND (a.id = ? OR a.slug = ?)
        LIMIT 1
      `,
      args: [pointId, appIdOrSlug, appIdOrSlug],
    }),
    getUserById(actorId),
  ]);
  if (ptRes.rows.length === 0) return null;

  const appId = String(ptRes.rows[0].app_id);
  const pointAuthorId = String(ptRes.rows[0].author_id);
  const appAuthorId = String(ptRes.rows[0].app_author_id);

  if (!canDeletePoint(actor, pointAuthorId, appAuthorId)) {
    return null;
  }

  const tx = await client.transaction("write");
  try {
    await tx.execute({
      sql: "DELETE FROM app_points WHERE id = ?",
      args: [pointId],
    });
    await tx.execute({
      sql: `UPDATE apps
            SET
              pros_count = (SELECT COUNT(*) FROM app_points WHERE app_id = ? AND kind = 'pro'),
              cons_count = (SELECT COUNT(*) FROM app_points WHERE app_id = ? AND kind = 'con')
            WHERE id = ?`,
      args: [appId, appId, appId],
    });
    await tx.commit();
  } catch (err) {
    await tx.rollback();
    throw err;
  }

  return listTopProsAndCons(appId, appAuthorId, actorId);
}

import { createClient as createWebClient, type Client } from "@libsql/client/web";
import path from "node:path";

let cachedClient: Client | null = null;
let cachedUrl: string | null = null;
let initPromise: Promise<void> | null = null;

function resolveDbConfig(): { url: string; authToken?: string } {
  const url = process.env.DATABASE_URL?.trim() || "file:./data/vibedrop.db";
  const authToken = process.env.DATABASE_AUTH_TOKEN?.trim() || undefined;
  return { url, authToken };
}

export async function getDbClient(): Promise<Client> {
  const { url, authToken } = resolveDbConfig();
  if (cachedClient && cachedUrl === url) {
    return cachedClient;
  }

  if (url.startsWith("file:")) {
    const filePath = url.slice("file:".length);
    if (filePath && filePath !== ":memory:") {
      const fs = await import("node:fs");
      const dir = path.dirname(
        path.resolve(/*turbopackIgnore: true*/ process.cwd(), filePath),
      );
      fs.mkdirSync(dir, { recursive: true });
    }
    const { createClient } = await import("@libsql/client");
    cachedClient = createClient({ url, authToken });
  } else {
    cachedClient = createWebClient({ url, authToken });
  }

  cachedUrl = url;
  initPromise = null;
  return cachedClient;
}

/**
 * Reset cached client & init state (used primarily in test suites).
 */
export function resetDbForTests(): void {
  if (cachedClient) {
    cachedClient.close();
  }
  cachedClient = null;
  cachedUrl = null;
  initPromise = null;
}

async function ensureColumnMigrations(client: Client): Promise<void> {
  const appsInfo = await client.execute("PRAGMA table_info(apps)");
  const appCols = new Set(appsInfo.rows.map((r) => String(r.name)));
  if (!appCols.has("pros_count")) {
    await client.execute(
      "ALTER TABLE apps ADD COLUMN pros_count INTEGER NOT NULL DEFAULT 0",
    );
  }
  if (!appCols.has("cons_count")) {
    await client.execute(
      "ALTER TABLE apps ADD COLUMN cons_count INTEGER NOT NULL DEFAULT 0",
    );
  }

  const usersInfo = await client.execute("PRAGMA table_info(users)");
  const userCols = new Set(usersInfo.rows.map((r) => String(r.name)));
  if (!userCols.has("role")) {
    await client.execute(
      "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'",
    );
  }
}

async function runSchemaMigrations(client: Client): Promise<void> {
  await client.executeMultiple(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      handle TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      email TEXT,
      avatar_url TEXT,
      provider TEXT NOT NULL,
      provider_account_id TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      bio TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(provider, provider_account_id)
    );

    CREATE TABLE IF NOT EXISTS apps (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      tagline TEXT NOT NULL,
      description TEXT NOT NULL,
      live_url TEXT NOT NULL,
      repo_url TEXT,
      category TEXT NOT NULL,
      vibe_tools TEXT NOT NULL,
      prompt_notes TEXT,
      screenshots TEXT NOT NULL,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      upvotes_count INTEGER NOT NULL DEFAULT 0,
      downvotes_count INTEGER NOT NULL DEFAULT 0,
      pros_count INTEGER NOT NULL DEFAULT 0,
      cons_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS votes (
      app_id TEXT NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      value INTEGER NOT NULL CHECK(value IN (1, -1)),
      created_at TEXT NOT NULL,
      PRIMARY KEY (app_id, user_id)
    );

    DROP TABLE IF EXISTS comments;

    CREATE TABLE IF NOT EXISTS app_points (
      id TEXT PRIMARY KEY,
      app_id TEXT NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK(kind IN ('pro', 'con')),
      body TEXT NOT NULL,
      upvotes_count INTEGER NOT NULL DEFAULT 0,
      downvotes_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS point_votes (
      point_id TEXT NOT NULL REFERENCES app_points(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      value INTEGER NOT NULL CHECK(value IN (1, -1)),
      created_at TEXT NOT NULL,
      PRIMARY KEY (point_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS uploaded_images (
      filename TEXT PRIMARY KEY,
      mime TEXT NOT NULL,
      data BLOB NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_apps_created_at ON apps(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_apps_net_score ON apps((upvotes_count - downvotes_count) DESC, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_apps_category ON apps(category);
    CREATE INDEX IF NOT EXISTS idx_app_points_top ON app_points(app_id, kind, (upvotes_count - downvotes_count) DESC, upvotes_count DESC, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_point_votes_user ON point_votes(user_id);
    CREATE INDEX IF NOT EXISTS idx_votes_user_id ON votes(user_id);
  `);

  await ensureColumnMigrations(client);
}

export async function ensureDbSchema(): Promise<Client> {
  const client = await getDbClient();
  if (!initPromise) {
    initPromise = runSchemaMigrations(client).catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return client;
}

import { Pool, type PoolClient, type QueryResultRow } from "pg";

export interface Queryable {
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<{ rows: R[]; rowCount: number | null }>;
}

let cachedPool: Pool | null = null;
let cachedConnString: string | null = null;
let initPromise: Promise<void> | null = null;

async function resolveConnectionString(): Promise<string> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const ctx = await getCloudflareContext({ async: true });
    const hyperdrive = (
      ctx?.env as { HYPERDRIVE?: { connectionString?: string } } | undefined
    )?.HYPERDRIVE;
    if (hyperdrive?.connectionString) {
      return hyperdrive.connectionString;
    }
  } catch {
    // Not running inside Cloudflare Workers
  }

  return (
    process.env.DATABASE_URL?.trim() ||
    "postgresql://vibedrop:vibedrop@127.0.0.1:5432/vibedrop"
  );
}

export async function getDbPool(): Promise<Pool> {
  const connectionString = await resolveConnectionString();
  if (cachedPool && cachedConnString === connectionString) {
    return cachedPool;
  }

  if (cachedPool) {
    await cachedPool.end().catch(() => undefined);
  }

  cachedPool = new Pool({
    connectionString,
    max: 5,
  });
  cachedConnString = connectionString;
  initPromise = null;
  return cachedPool;
}

export async function resetDbForTests(): Promise<void> {
  if (cachedPool) {
    await cachedPool.end().catch(() => undefined);
  }
  cachedPool = null;
  cachedConnString = null;
  initPromise = null;
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const pool = await ensureDbSchema();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

async function runSchemaMigrations(pool: Pool): Promise<void> {
  await pool.query(`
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
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (provider, provider_account_id)
    );

    ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';

    CREATE TABLE IF NOT EXISTS apps (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      tagline TEXT NOT NULL,
      description TEXT NOT NULL,
      live_url TEXT NOT NULL,
      repo_url TEXT,
      category TEXT NOT NULL,
      vibe_tools JSONB NOT NULL DEFAULT '[]'::jsonb,
      prompt_notes TEXT,
      screenshots JSONB NOT NULL DEFAULT '[]'::jsonb,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      upvotes_count INTEGER NOT NULL DEFAULT 0,
      downvotes_count INTEGER NOT NULL DEFAULT 0,
      pros_count INTEGER NOT NULL DEFAULT 0,
      cons_count INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE apps ADD COLUMN IF NOT EXISTS pros_count INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE apps ADD COLUMN IF NOT EXISTS cons_count INTEGER NOT NULL DEFAULT 0;

    CREATE TABLE IF NOT EXISTS votes (
      app_id TEXT NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      value INTEGER NOT NULL CHECK (value IN (1, -1)),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (app_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS app_points (
      id TEXT PRIMARY KEY,
      app_id TEXT NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK (kind IN ('pro', 'con')),
      body TEXT NOT NULL,
      upvotes_count INTEGER NOT NULL DEFAULT 0,
      downvotes_count INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS point_votes (
      point_id TEXT NOT NULL REFERENCES app_points(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      value INTEGER NOT NULL CHECK (value IN (1, -1)),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (point_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS uploaded_images (
      filename TEXT PRIMARY KEY,
      mime TEXT NOT NULL,
      data BYTEA NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_apps_created_at ON apps (created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_apps_net_score ON apps ((upvotes_count - downvotes_count) DESC, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_apps_category ON apps (category);
    CREATE INDEX IF NOT EXISTS idx_apps_vibe_tools ON apps USING GIN (vibe_tools);
    CREATE INDEX IF NOT EXISTS idx_app_points_top ON app_points (app_id, kind, (upvotes_count - downvotes_count) DESC, upvotes_count DESC, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_point_votes_user ON point_votes (user_id);
    CREATE INDEX IF NOT EXISTS idx_votes_user_id ON votes (user_id);
  `);
}

export async function ensureDbSchema(): Promise<Pool> {
  const pool = await getDbPool();
  if (!initPromise) {
    initPromise = runSchemaMigrations(pool).catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return pool;
}

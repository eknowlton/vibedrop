import { Pool, type PoolClient, type QueryResultRow } from "pg";

export interface Queryable {
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<{ rows: R[]; rowCount: number | null }>;
}

const CLOUDFLARE_CONTEXT_SYMBOL = Symbol.for("__cloudflare-context__");

interface CloudflareContextLike {
  env?: {
    HYPERDRIVE?: { connectionString?: string };
  };
  ctx?: object;
}

function getCloudflareRequestContext(): CloudflareContextLike | null {
  try {
    const store = (globalThis as Record<symbol, unknown>)[
      CLOUDFLARE_CONTEXT_SYMBOL
    ] as CloudflareContextLike | undefined;
    if (store && typeof store === "object") {
      return store;
    }
  } catch {
    // Ignore outside Cloudflare runtime
  }
  return null;
}

// In Cloudflare Workers, I/O objects (TCP sockets) cannot be shared across HTTP requests.
// Keying pools by the per-request ExecutionContext guarantees isolation within a single request.
const requestPools = new WeakMap<object, Pool>();

let nodeCachedPool: Pool | null = null;
let nodeCachedConnString: string | null = null;
let schemaVerified = false;
let nodeInitPromise: Promise<void> | null = null;

function resolveConnectionString(cfCtx: CloudflareContextLike | null): string {
  const hyperdriveConn = cfCtx?.env?.HYPERDRIVE?.connectionString;
  if (hyperdriveConn) {
    return hyperdriveConn;
  }
  return (
    process.env.DATABASE_URL?.trim() ||
    "postgresql://vibedrop:vibedrop@127.0.0.1:5432/vibedrop"
  );
}

function createManagedPool(connectionString: string, inWorker: boolean): Pool {
  const pool = new Pool({
    connectionString,
    max: inWorker ? 3 : 10,
    idleTimeoutMillis: inWorker ? 0 : 10_000,
    connectionTimeoutMillis: 8_000,
    allowExitOnIdle: true,
  });
  // Prevent unhandled EventEmitter errors on idle socket resets from crashing Workers.
  pool.on("error", (err) => {
    console.error("PostgreSQL pool error:", err);
  });
  return pool;
}

export async function getDbPool(): Promise<Pool> {
  const cfCtx = getCloudflareRequestContext();
  const connectionString = resolveConnectionString(cfCtx);

  if (cfCtx?.ctx) {
    const existing = requestPools.get(cfCtx.ctx);
    if (existing) return existing;
    const pool = createManagedPool(connectionString, true);
    requestPools.set(cfCtx.ctx, pool);
    return pool;
  }

  if (nodeCachedPool && nodeCachedConnString === connectionString) {
    return nodeCachedPool;
  }

  if (nodeCachedPool) {
    await nodeCachedPool.end().catch(() => undefined);
  }

  nodeCachedPool = createManagedPool(connectionString, false);
  nodeCachedConnString = connectionString;
  schemaVerified = false;
  nodeInitPromise = null;
  return nodeCachedPool;
}

export async function resetDbForTests(): Promise<void> {
  if (nodeCachedPool) {
    await nodeCachedPool.end().catch(() => undefined);
  }
  nodeCachedPool = null;
  nodeCachedConnString = null;
  schemaVerified = false;
  nodeInitPromise = null;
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

async function isSchemaAlreadyPresent(pool: Pool): Promise<boolean> {
  const res = await pool.query<{
    has_users_role: boolean;
    has_points: boolean;
    has_uploads: boolean;
    has_apps_claimed_at: boolean;
    has_apps_submitted_by: boolean;
    has_app_claims: boolean;
  }>(`
    SELECT
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'role'
      ) AS has_users_role,
      to_regclass('public.app_points') IS NOT NULL AS has_points,
      to_regclass('public.uploaded_images') IS NOT NULL AS has_uploads,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'apps' AND column_name = 'claimed_at'
      ) AS has_apps_claimed_at,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'apps' AND column_name = 'submitted_by_id'
      ) AS has_apps_submitted_by,
      to_regclass('public.app_claims') IS NOT NULL AS has_app_claims
  `);
  const row = res.rows[0];
  return Boolean(
    row?.has_users_role &&
      row?.has_points &&
      row?.has_uploads &&
      row?.has_apps_claimed_at &&
      row?.has_apps_submitted_by &&
      row?.has_app_claims,
  );
}

async function runSchemaMigrations(pool: Pool): Promise<void> {
  if (await isSchemaAlreadyPresent(pool)) {
    return;
  }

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
    ALTER TABLE apps ADD COLUMN IF NOT EXISTS submitted_by_id TEXT REFERENCES users(id) ON DELETE SET NULL;
    ALTER TABLE apps ADD COLUMN IF NOT EXISTS claimed_at TIMESTAMPTZ;
    UPDATE apps SET submitted_by_id = author_id WHERE submitted_by_id IS NULL;

    CREATE TABLE IF NOT EXISTS app_claims (
      id TEXT PRIMARY KEY,
      app_id TEXT NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
      claimant_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      method TEXT NOT NULL CHECK (method IN ('github_owner', 'well_known', 'meta_tag', 'manual')),
      verification_token TEXT,
      proof_note TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      reviewed_by_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      rejection_reason TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      resolved_at TIMESTAMPTZ
    );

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
    CREATE UNIQUE INDEX IF NOT EXISTS idx_app_claims_pending_unique ON app_claims (app_id, claimant_id) WHERE status = 'pending';
    CREATE INDEX IF NOT EXISTS idx_app_claims_app_status ON app_claims (app_id, status, created_at DESC);
  `);
}

export async function ensureDbSchema(): Promise<Pool> {
  const pool = await getDbPool();
  if (schemaVerified) {
    return pool;
  }

  // Never share an in-flight migration promise across separate Cloudflare Worker requests.
  if (getCloudflareRequestContext()?.ctx) {
    await runSchemaMigrations(pool);
    schemaVerified = true;
    return pool;
  }

  if (!nodeInitPromise) {
    nodeInitPromise = runSchemaMigrations(pool)
      .then(() => {
        schemaVerified = true;
      })
      .catch((err) => {
        nodeInitPromise = null;
        throw err;
      });
  }
  await nodeInitPromise;
  return pool;
}

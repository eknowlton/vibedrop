import type { Pool } from "pg";

let seedChecked = false;
let nodeSeedPromise: Promise<void> | null = null;

export function resetSeedStateForTests(): void {
  seedChecked = false;
  nodeSeedPromise = null;
}

export async function ensureSeedData(pool: Pool): Promise<void> {
  if (process.env.DISABLE_AUTO_SEED === "true" || seedChecked) {
    return;
  }

  const inWorker = Boolean(
    (globalThis as Record<symbol, unknown>)[
      Symbol.for("__cloudflare-context__")
    ],
  );

  // Never share an in-flight seed promise across Cloudflare Worker requests.
  if (inWorker) {
    await runSeed(pool);
    seedChecked = true;
    return;
  }

  if (!nodeSeedPromise) {
    nodeSeedPromise = runSeed(pool)
      .then(() => {
        seedChecked = true;
      })
      .catch((err) => {
        nodeSeedPromise = null;
        throw err;
      });
  }
  await nodeSeedPromise;
}

async function runSeed(pool: Pool): Promise<void> {
  const existing = await pool.query<{ count: string }>(
    "SELECT COUNT(*)::text AS count FROM apps",
  );
  const count = Number(existing.rows[0]?.count ?? 0);
  if (count > 0) return;

  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();

  const users = [
    {
      id: "user-maya",
      handle: "mayavibes",
      name: "Maya Lin",
      email: "maya@example.com",
      avatar_url: "https://api.dicebear.com/9.x/glass/svg?seed=mayavibes",
      provider: "github",
      provider_account_id: "seed-github-maya",
      bio: "Shipping tiny AI dev tools on weekends.",
      created_at: hoursAgo(120),
    },
    {
      id: "user-devon",
      handle: "devonships",
      name: "Devon Brooks",
      email: "devon@example.com",
      avatar_url: "https://api.dicebear.com/9.x/glass/svg?seed=devonships",
      provider: "github",
      provider_account_id: "seed-github-devon",
      bio: "Audio toys, WebGPU shaders, and productivity experiments.",
      created_at: hoursAgo(96),
    },
    {
      id: "user-sol",
      handle: "solarcade",
      name: "Sol Park",
      email: "sol@example.com",
      avatar_url: "https://api.dicebear.com/9.x/glass/svg?seed=solarcade",
      provider: "github",
      provider_account_id: "seed-github-sol",
      bio: "Making rhythm games purely from voice prompts.",
      created_at: hoursAgo(72),
    },
  ];

  for (const u of users) {
    await pool.query(
      `INSERT INTO users (id, handle, name, email, avatar_url, provider, provider_account_id, role, bio, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'user', $8, $9)
       ON CONFLICT (id) DO NOTHING`,
      [
        u.id,
        u.handle,
        u.name,
        u.email,
        u.avatar_url,
        u.provider,
        u.provider_account_id,
        u.bio,
        u.created_at,
      ],
    );
  }

  const apps = [
    {
      id: "app-promptdiff",
      slug: "promptdiff-studio",
      title: "PromptDiff Studio",
      tagline: "Side-by-side LLM prompt evaluator with live latency & token diffs",
      description:
        "Built over a rainy Saturday to stop guessing whether my prompt tweaks actually improved JSON reliability. Paste a prompt template, run it across test cases, and inspect structural diffs + TTFT charts in one tab.",
      live_url: "https://promptdiff.example.com",
      repo_url: "https://github.com/example/promptdiff-studio",
      category: "AI & Agents",
      vibe_tools: JSON.stringify(["Antigravity", "Claude Code"]),
      prompt_notes:
        "Started with a single prompt asking for a local-first prompt matrix with virtualized diff rows. Iterated 4 rounds on the streaming parser and keyboard shortcuts (J/K to jump between regressions).",
      screenshots: JSON.stringify(["/demo-previews/promptdiff.svg"]),
      author_id: "user-maya",
      created_at: hoursAgo(4),
    },
    {
      id: "app-synthfocus",
      slug: "synthfocus-garden",
      title: "SynthFocus Garden",
      tagline: "Procedural lo-fi WebAudio generator that grows pixel plants while you work",
      description:
        "Zero MP3 loops—every chord progression, vinyl crackle, and rain layer is synthesized live in WebAudio. Finish a 25-minute sprint and your greenhouse unlocks a new procedural fern or bonsai.",
      live_url: "https://synthfocus.example.com",
      repo_url: "https://github.com/example/synthfocus-garden",
      category: "Productivity",
      vibe_tools: JSON.stringify(["Cursor", "v0"]),
      prompt_notes:
        "Asked the model to avoid external audio libraries and use raw AudioContext oscillators + filtered pink noise. Biggest win was asking it to expose a 'coziness' slider that detunes Rhodes voices slightly.",
      screenshots: JSON.stringify(["/demo-previews/synthfocus.svg"]),
      author_id: "user-devon",
      created_at: hoursAgo(11),
    },
    {
      id: "app-beatbounce",
      slug: "beatbounce-arena",
      title: "BeatBounce Arena",
      tagline: "60fps neon rhythm platformer where platforms pulse to any MP3 beat",
      description:
        "Drop any track or pick one of three built-in synthwave loops. An FFT beat detector shifts obstacles and gravity wells in real time. Built purely to test how far vibe-coded canvas physics could go.",
      live_url: "https://beatbounce.example.com",
      repo_url: null,
      category: "Games",
      vibe_tools: JSON.stringify(["Antigravity", "Lovable"]),
      prompt_notes:
        "Prompted a fixed-timestep HTML5 Canvas loop decoupled from requestAnimationFrame jitter, plus coyote time and jump buffering so controls feel crisp instead of floaty.",
      screenshots: JSON.stringify(["/demo-previews/beatbounce.svg"]),
      author_id: "user-sol",
      created_at: hoursAgo(20),
    },
    {
      id: "app-schemasketch",
      slug: "schemasketch",
      title: "SchemaSketch",
      tagline: "Sketch database tables on a canvas and export SQLite or Postgres DDL",
      description:
        "Lightweight visual ER whiteboard for fast weekend builds. Drag tables, connect foreign keys, and copy clean migrations without creating an account or fighting heavy enterprise diagramming tools.",
      live_url: "https://schemasketch.example.com",
      repo_url: "https://github.com/example/schemasketch",
      category: "Dev Tools",
      vibe_tools: JSON.stringify(["Bolt", "Cursor"]),
      prompt_notes:
        "Focused the system prompt around SVG bezier connectors with automatic port snapping and undo/redo history via immutable snapshots.",
      screenshots: JSON.stringify(["/demo-previews/schemasketch.svg"]),
      author_id: "user-maya",
      created_at: hoursAgo(34),
    },
  ];

  for (const a of apps) {
    await pool.query(
      `INSERT INTO apps (id, slug, title, tagline, description, live_url, repo_url, category, vibe_tools, prompt_notes, screenshots, author_id, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11::jsonb, $12, $13, $14)
       ON CONFLICT (id) DO NOTHING`,
      [
        a.id,
        a.slug,
        a.title,
        a.tagline,
        a.description,
        a.live_url,
        a.repo_url,
        a.category,
        a.vibe_tools,
        a.prompt_notes,
        a.screenshots,
        a.author_id,
        a.created_at,
        a.created_at,
      ],
    );
  }

  const votes = [
    { app_id: "app-promptdiff", user_id: "user-maya", value: 1 },
    { app_id: "app-promptdiff", user_id: "user-devon", value: 1 },
    { app_id: "app-promptdiff", user_id: "user-sol", value: 1 },
    { app_id: "app-synthfocus", user_id: "user-devon", value: 1 },
    { app_id: "app-synthfocus", user_id: "user-maya", value: 1 },
    { app_id: "app-beatbounce", user_id: "user-sol", value: 1 },
    { app_id: "app-beatbounce", user_id: "user-devon", value: 1 },
    { app_id: "app-schemasketch", user_id: "user-maya", value: 1 },
    { app_id: "app-schemasketch", user_id: "user-sol", value: -1 },
  ];

  for (const v of votes) {
    await pool.query(
      `INSERT INTO votes (app_id, user_id, value, created_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (app_id, user_id) DO NOTHING`,
      [v.app_id, v.user_id, v.value, hoursAgo(2)],
    );
  }

  const points = [
    {
      id: "pt-1",
      app_id: "app-promptdiff",
      author_id: "user-devon",
      kind: "pro",
      body: "J/K keyboard navigation across regressions makes reviewing 30+ prompt runs super fast.",
      created_at: hoursAgo(3),
    },
    {
      id: "pt-2",
      app_id: "app-promptdiff",
      author_id: "user-sol",
      kind: "pro",
      body: "Clean side-by-side JSON diff highlights without bloated enterprise dashboards.",
      created_at: hoursAgo(2.5),
    },
    {
      id: "pt-3",
      app_id: "app-promptdiff",
      author_id: "user-devon",
      kind: "con",
      body: "No CSV or Markdown export yet when you want to share eval results in Slack.",
      created_at: hoursAgo(2),
    },
    {
      id: "pt-4",
      app_id: "app-synthfocus",
      author_id: "user-sol",
      kind: "pro",
      body: "Raw WebAudio synthesis loads instantaneously with zero audio file buffering.",
      created_at: hoursAgo(8),
    },
    {
      id: "pt-5",
      app_id: "app-synthfocus",
      author_id: "user-maya",
      kind: "con",
      body: "Pixel plant greenhouse resets if you clear browser localStorage.",
      created_at: hoursAgo(6),
    },
    {
      id: "pt-6",
      app_id: "app-beatbounce",
      author_id: "user-maya",
      kind: "pro",
      body: "Coyote time and jump buffering feel surprisingly tight for a canvas game.",
      created_at: hoursAgo(12),
    },
    {
      id: "pt-7",
      app_id: "app-beatbounce",
      author_id: "user-devon",
      kind: "con",
      body: "Mobile Safari requires an extra tap before the WebAudio beat detector unlocks.",
      created_at: hoursAgo(10),
    },
  ];

  for (const p of points) {
    await pool.query(
      `INSERT INTO app_points (id, app_id, author_id, kind, body, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO NOTHING`,
      [p.id, p.app_id, p.author_id, p.kind, p.body, p.created_at],
    );
  }

  const pointVotes = [
    { point_id: "pt-1", user_id: "user-devon", value: 1 },
    { point_id: "pt-1", user_id: "user-maya", value: 1 },
    { point_id: "pt-1", user_id: "user-sol", value: 1 },
    { point_id: "pt-2", user_id: "user-sol", value: 1 },
    { point_id: "pt-2", user_id: "user-maya", value: 1 },
    { point_id: "pt-3", user_id: "user-devon", value: 1 },
    { point_id: "pt-3", user_id: "user-maya", value: 1 },
    { point_id: "pt-4", user_id: "user-sol", value: 1 },
    { point_id: "pt-4", user_id: "user-devon", value: 1 },
    { point_id: "pt-5", user_id: "user-maya", value: 1 },
    { point_id: "pt-6", user_id: "user-maya", value: 1 },
    { point_id: "pt-6", user_id: "user-sol", value: 1 },
    { point_id: "pt-7", user_id: "user-devon", value: 1 },
  ];

  for (const pv of pointVotes) {
    await pool.query(
      `INSERT INTO point_votes (point_id, user_id, value, created_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (point_id, user_id) DO NOTHING`,
      [pv.point_id, pv.user_id, pv.value, hoursAgo(1)],
    );
  }

  await pool.query(`
    UPDATE app_points
    SET
      upvotes_count = (SELECT COUNT(*) FROM point_votes WHERE point_votes.point_id = app_points.id AND point_votes.value = 1),
      downvotes_count = (SELECT COUNT(*) FROM point_votes WHERE point_votes.point_id = app_points.id AND point_votes.value = -1);
  `);

  await pool.query(`
    UPDATE apps
    SET
      upvotes_count = (SELECT COUNT(*) FROM votes WHERE votes.app_id = apps.id AND votes.value = 1),
      downvotes_count = (SELECT COUNT(*) FROM votes WHERE votes.app_id = apps.id AND votes.value = -1),
      pros_count = (SELECT COUNT(*) FROM app_points WHERE app_points.app_id = apps.id AND app_points.kind = 'pro'),
      cons_count = (SELECT COUNT(*) FROM app_points WHERE app_points.app_id = apps.id AND app_points.kind = 'con');
  `);
}

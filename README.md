# VibeDrop

Community link & showcase repository for **vibe-coded applications** — share what you built, upvote/downvote apps, swap prompt stories, and rate the top 5 pros and top 5 cons.

## Features

- **Hot / Top / New Ranking & Pagination**: Time-decayed Hot ranking, Top Voted ranking with time windows, Newest first, search, category pills, AI tool filters, and PostgreSQL-backed pagination on the front page.
- **Upvote & Downvote System**: Atomic vote toggling (+1, -1, or unvote) with net score tracking.
- **Top 5 Pros & Top 5 Cons**: Community members can submit concise Pros & Cons and vote them up or down; each app displays only the top-rated 5 Pros and top-rated 5 Cons.
- **Owner & Admin Edit Permissions**: Makers can edit their own submissions, and admins (`ADMIN_HANDLES` or DB `role = 'admin'`) can edit and moderate all submissions.
- **Vibe-Stack Metadata**: Tag the AI tools used (`Antigravity`, `Cursor`, `Claude Code`, `v0`, `Lovable`, `Bolt`, etc.), share prompt notes, live app link, and optional source repo URL. GitHub repositories show stars and the five newest public forks, with a link to the full fork list.
- **Screenshot Uploads**: Upload PNG/JPG/WebP/GIF previews (magic-byte validated) or paste image URLs.
- **GitHub OAuth + Preview Auth**: Built with Auth.js (`next-auth`) supporting **GitHub** OAuth, plus an optional local preview handle login for development.

## Local Development (with Docker Compose PostgreSQL)

```bash
npm install
cp .env.example .env.local
docker compose up -d postgres
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The schema and initial showcase apps are created automatically on first request.

## Configuring GitHub OAuth

Set your GitHub OAuth app credentials in `.env.local` (or your hosting provider's environment variables):

- **GitHub**: `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` — Callback URL: `<ORIGIN>/api/auth/callback/github`

In production, set `AUTH_SECRET` to a strong random value (`openssl rand -base64 32`) and remove or set `ENABLE_DEMO_AUTH="false"`. To grant admin permissions (editing/moderating any submission), set `ADMIN_HANDLES="handle1,handle2"` in your environment.

## Google Analytics

Google Analytics 4 is configured with measurement ID `G-XZQGM8VD6R`. It records page views on initial load and client-side navigation, plus successful app submissions/edits, app votes, and community pro/con submissions and votes. Event parameters contain action types only; submitted text and app/user identifiers are not sent as custom event data.

## Deploying to Cloudflare Workers (`vibedrop.01a.in`)

This repo includes [`wrangler.jsonc`](./wrangler.jsonc), [`open-next.config.ts`](./open-next.config.ts), [`docker-compose.yml`](./docker-compose.yml), and [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) configured for `vibedrop.01a.in` using `@opennextjs/cloudflare` and PostgreSQL.

### Prerequisites

1. **Cloudflare DNS**: Ensure the `01a.in` zone is active in your Cloudflare account (Wrangler's `custom_domain: true` route automatically creates the DNS record and TLS certificate for `vibedrop.01a.in`).
2. **Hosted PostgreSQL**: Provision a PostgreSQL database (e.g. Neon, Supabase, RDS, Railway) and optionally bind **Cloudflare Hyperdrive** in `wrangler.jsonc` for edge connection pooling.
3. **GitHub OAuth App**: Set the Authorization callback URL to `https://vibedrop.01a.in/api/auth/callback/github`.
4. **Optional R2 Uploads Bucket**: On Workers without R2, uploaded screenshots (up to 2 MB) are stored in the Postgres `uploaded_images` table (`BYTEA`). To use Cloudflare R2 for up to 5 MB uploads, run `npx wrangler r2 bucket create vibedrop-uploads` and uncomment `r2_buckets` in `wrangler.jsonc`.

### GitHub Repository Secrets

Add these secrets under **GitHub → Settings → Secrets and variables → Actions**:

- `CLOUDFLARE_API_TOKEN` — API token with **Edit Cloudflare Workers** + **Zone / DNS** permissions for `01a.in`
- `CLOUDFLARE_ACCOUNT_ID` — Your Cloudflare Account ID
- `AUTH_SECRET` — Random secret (`openssl rand -base64 32`)
- `AUTH_GITHUB_ID` — GitHub OAuth Client ID
- `AUTH_GITHUB_SECRET` — GitHub OAuth Client Secret
- `DATABASE_URL` — PostgreSQL connection string (`postgresql://...`)
- `ADMIN_HANDLES` — (Optional) Comma-separated GitHub handles granted admin permissions

Pushing to `main` (or manually triggering the **Deploy to Cloudflare Workers** workflow) runs unit & Postgres repository tests against a `postgres:17-alpine` service container, builds the OpenNext Cloudflare bundle, syncs secrets, and deploys to `https://vibedrop.01a.in`.

## Scripts

- `npm run dev` — Start dev server
- `npm run build` — Standard Next.js production build
- `npm run build:cf` — Build OpenNext Cloudflare Workers bundle
- `npm run deploy` — Build & deploy manually with Wrangler
- `npm test` — Run unit & PostgreSQL repository tests

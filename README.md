# VibeDrop

Community link & showcase repository for **vibe-coded applications** — share what you built, upvote/downvote apps, swap prompt stories, and exchange structured, nested feedback.

## Features

- **Hot / Top / New Ranking Feeds & Pagination**: Time-decayed Hot ranking, Top Voted (`/top`) leaderboard with time windows, Newest (`/new`), search, category pills, AI tool filters, and SQL-backed pagination.
- **Upvote & Downvote System**: Atomic vote toggling (+1, -1, or unvote) with net score tracking.
- **Top 5 Pros & Top 5 Cons**: Community members can submit concise Pros & Cons and vote them up or down; each app displays only the top-rated 5 Pros and top-rated 5 Cons.
- **Vibe-Stack Metadata**: Tag the AI tools used (`Antigravity`, `Cursor`, `Claude Code`, `v0`, `Lovable`, `Bolt`, etc.), share prompt notes, live app link, and optional source repo URL.
- **Screenshot Uploads**: Upload PNG/JPG/WebP/GIF previews (magic-byte validated) or paste image URLs.
- **GitHub OAuth + Preview Auth**: Built with Auth.js (`next-auth`) supporting **GitHub** OAuth, plus an optional local preview handle login for development.

## Local Development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Configuring GitHub OAuth

Set your GitHub OAuth app credentials in `.env.local` (or your hosting provider's environment variables):

- **GitHub**: `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` — Callback URL: `<ORIGIN>/api/auth/callback/github`

In production, set `AUTH_SECRET` to a strong random value (`openssl rand -base64 32`) and remove or set `ENABLE_DEMO_AUTH="false"`. To grant admin permissions (editing/moderating any submission), set `ADMIN_HANDLES="handle1,handle2"` in your environment.

## Deploying to Cloudflare Workers (`vibedrop.01a.in`)

This repo includes [`wrangler.jsonc`](./wrangler.jsonc), [`open-next.config.ts`](./open-next.config.ts), and [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) configured for `vibedrop.01a.in` using `@opennextjs/cloudflare`.

### Prerequisites

1. **Cloudflare DNS**: Ensure the `01a.in` zone is active in your Cloudflare account (Wrangler's `custom_domain: true` route automatically creates the DNS record and TLS certificate for `vibedrop.01a.in`).
2. **Hosted Database (Turso / libSQL)**: Create a Turso database (`libsql://...`) and auth token so Cloudflare Workers isolates share persistent state.
3. **GitHub OAuth App**: Set the Authorization callback URL to `https://vibedrop.01a.in/api/auth/callback/github`.
4. **Optional R2 Uploads Bucket**: By default on Workers, uploaded screenshots (up to 2 MB) are stored in the `uploaded_images` SQL table. To use Cloudflare R2 for up to 5 MB uploads, run `npx wrangler r2 bucket create vibedrop-uploads` and uncomment `r2_buckets` in `wrangler.jsonc`.

### GitHub Repository Secrets

Add these secrets under **GitHub → Settings → Secrets and variables → Actions**:

- `CLOUDFLARE_API_TOKEN` — API token with **Edit Cloudflare Workers** + **Zone / DNS** permissions for `01a.in`
- `CLOUDFLARE_ACCOUNT_ID` — Your Cloudflare Account ID
- `AUTH_SECRET` — Random secret (`openssl rand -base64 32`)
- `AUTH_GITHUB_ID` — GitHub OAuth Client ID
- `AUTH_GITHUB_SECRET` — GitHub OAuth Client Secret
- `DATABASE_URL` — Turso `libsql://...` URL
- `DATABASE_AUTH_TOKEN` — Turso auth token
- `ADMIN_HANDLES` — (Optional) Comma-separated GitHub handles granted admin permissions

Pushing to `main` (or manually triggering the **Deploy to Cloudflare Workers** workflow) runs tests, builds the OpenNext Cloudflare bundle, syncs secrets, and deploys to `https://vibedrop.01a.in`.

## Scripts

- `npm run dev` — Start dev server
- `npm run build` — Standard Next.js production build
- `npm run build:cf` — Build OpenNext Cloudflare Workers bundle
- `npm run deploy` — Build & deploy manually with Wrangler
- `npm test` — Run unit & repository tests

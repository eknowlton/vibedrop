import type { Metadata } from "next";
import type { AppListing } from "./types";

export const SITE_NAME = "VibeDrop";
export const DEFAULT_SITE_URL = "https://vibedrop.01a.in";
export const SITE_TITLE =
  "VibeDrop — Community Repository for Vibe-Coded Apps";
export const SITE_DESCRIPTION =
  "Show off what you vibed, upvote your favorites, and rate top pros and cons.";

export const OG_IMAGE_SIZE = {
  width: 1200,
  height: 630,
} as const;

export function getSiteUrl(): URL {
  const candidates = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.AUTH_URL,
    process.env.SITE_URL,
    DEFAULT_SITE_URL,
  ];

  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (!trimmed) continue;
    try {
      return new URL(trimmed);
    } catch {
      // Ignore malformed env values and fall through to next candidate
    }
  }

  return new URL(DEFAULT_SITE_URL);
}

export function truncateText(text: string, maxLength: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }
  if (maxLength <= 1) {
    return normalized.slice(0, maxLength);
  }
  const sliced = normalized.slice(0, maxLength - 1).trimEnd();
  return `${sliced}…`;
}

export function formatAppSocialDescription(app: AppListing): string {
  const tools = app.vibeTools.slice(0, 3).join(", ");
  const metaParts = [
    app.category,
    tools ? `Built with ${tools}` : null,
    `by @${app.author.handle}`,
  ].filter(Boolean);

  const header = `${app.tagline.trim()} (${metaParts.join(" · ")})`;
  const cleanDescription = app.description.replace(/\s+/g, " ").trim();

  if (!cleanDescription || cleanDescription === app.tagline.trim()) {
    return truncateText(header, 200);
  }

  return truncateText(`${header} — ${cleanDescription}`, 200);
}

export function buildAppSocialMetadata(app: AppListing): Metadata {
  const pageTitle = `${app.title} — ${app.category}`;
  const fullTitle = `${app.title} — ${truncateText(app.tagline, 60)} | ${SITE_NAME}`;
  const description = formatAppSocialDescription(app);
  const canonicalPath = `/apps/${app.slug}`;

  return {
    title: pageTitle,
    description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: "article",
      url: canonicalPath,
      siteName: SITE_NAME,
      title: fullTitle,
      description,
      publishedTime: app.createdAt,
      modifiedTime: app.updatedAt,
      authors: [`@${app.author.handle}`],
      tags: [app.category, ...app.vibeTools],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
    },
  };
}

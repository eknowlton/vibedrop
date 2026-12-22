import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildAppSocialMetadata,
  DEFAULT_SITE_URL,
  formatAppSocialDescription,
  getSiteUrl,
  truncateText,
} from "../src/lib/seo";
import type { AppListing } from "../src/lib/types";

const SAMPLE_APP: AppListing = {
  id: "app-1",
  slug: "synthfocus",
  title: "SynthFocus",
  tagline: "Ambient Pomodoro timer with generative WebAudio soundscapes",
  description:
    "A distraction-free focus timer that synthesizes rain and lo-fi chords directly in the browser using WebAudio.",
  liveUrl: "https://synthfocus.example.com",
  repoUrl: "https://github.com/example/synthfocus",
  category: "Productivity",
  vibeTools: ["Antigravity", "Cursor"],
  promptNotes: "Built in an afternoon.",
  screenshots: ["/demo-previews/synthfocus.svg"],
  author: {
    id: "user-1",
    handle: "maya_vibes",
    name: "Maya Chen",
    avatarUrl: null,
  },
  submittedBy: null,
  claimedAt: null,
  upvotesCount: 42,
  downvotesCount: 2,
  netScore: 40,
  prosCount: 5,
  consCount: 2,
  userVote: 0,
  hotScore: 12.5,
  createdAt: "2026-12-15T12:00:00.000Z",
  updatedAt: "2026-12-16T12:00:00.000Z",
};

describe("SEO & social metadata helpers", () => {
  it("resolves getSiteUrl with fallback and ignores malformed env values", () => {
    const prevNextPublic = process.env.NEXT_PUBLIC_SITE_URL;
    const prevAuthUrl = process.env.AUTH_URL;
    const prevSiteUrl = process.env.SITE_URL;

    try {
      process.env.NEXT_PUBLIC_SITE_URL = "not a url";
      process.env.AUTH_URL = "https://custom.vibedrop.dev";
      process.env.SITE_URL = "";
      assert.equal(getSiteUrl().toString(), "https://custom.vibedrop.dev/");

      process.env.NEXT_PUBLIC_SITE_URL = "";
      process.env.AUTH_URL = "";
      assert.equal(getSiteUrl().toString(), `${DEFAULT_SITE_URL}/`);
    } finally {
      process.env.NEXT_PUBLIC_SITE_URL = prevNextPublic;
      process.env.AUTH_URL = prevAuthUrl;
      process.env.SITE_URL = prevSiteUrl;
    }
  });

  it("truncates long text cleanly with ellipsis", () => {
    assert.equal(truncateText("  hello   world  ", 20), "hello world");
    assert.equal(truncateText("abcdefghij", 6), "abcde…");
  });

  it("includes submission details in social description and metadata", () => {
    const description = formatAppSocialDescription(SAMPLE_APP);
    assert.match(description, /Ambient Pomodoro timer/);
    assert.match(description, /Productivity/);
    assert.match(description, /Antigravity, Cursor/);
    assert.match(description, /@maya_vibes/);
    assert.ok(description.length <= 200);

    const meta = buildAppSocialMetadata(SAMPLE_APP);
    assert.equal(meta.title, "SynthFocus — Productivity");
    assert.equal(meta.alternates?.canonical, "/apps/synthfocus");
    assert.equal(meta.openGraph?.siteName, "VibeDrop");
    assert.equal(meta.openGraph?.url, "/apps/synthfocus");
    assert.match(String(meta.openGraph?.title), /SynthFocus/);
    assert.match(String(meta.twitter?.title), /SynthFocus/);
    assert.equal((meta.twitter as { card?: string })?.card, "summary_large_image");
  });
});

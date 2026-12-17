import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { computeHotScore } from "../src/lib/constants";
import { resetDbForTests } from "../src/lib/db";
import {
  castPointVote,
  castVote,
  createApp,
  createAppPoint,
  deleteApp,
  deleteAppPoint,
  getAppBySlugOrId,
  getMakerStats,
  listApps,
  listAppsPaginated,
  listTopProsAndCons,
  setUserRole,
  updateApp,
  upsertOAuthUser,
} from "../src/lib/repository";
import { resetSeedStateForTests } from "../src/lib/seed";
import { detectImageFormat } from "../src/lib/uploads";
import { createAppSchema, createPointSchema } from "../src/lib/validation";

let tempDir: string;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "vibedrop-test-"));
  process.env.DATABASE_URL = `file:${path.join(tempDir, "test.db")}`;
  process.env.DISABLE_AUTO_SEED = "true";
  resetDbForTests();
  resetSeedStateForTests();
});

afterEach(() => {
  resetDbForTests();
  resetSeedStateForTests();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("Ranking & Validation", () => {
  it("computes higher hot score for fresher or higher-voted apps", () => {
    const now = Date.now();
    const oneHourAgo = new Date(now - 3_600_000).toISOString();
    const twoDaysAgo = new Date(now - 48 * 3_600_000).toISOString();

    const freshScore = computeHotScore(10, 1, oneHourAgo, now);
    const staleScore = computeHotScore(10, 1, twoDaysAgo, now);
    assert.ok(freshScore > staleScore);

    const higherScore = computeHotScore(25, 0, oneHourAgo, now);
    assert.ok(higherScore > freshScore);
  });

  it("rejects unsafe javascript: URLs in app validation", () => {
    const parsed = createAppSchema.safeParse({
      title: "Bad App",
      tagline: "Should fail validation cleanly",
      description: "Testing that javascript protocol URLs are rejected.",
      liveUrl: "javascript:alert(1)",
      category: "Dev Tools",
      vibeTools: ["Cursor"],
    });
    assert.equal(parsed.success, false);
  });

  it("validates image magic bytes", () => {
    const pngHeader = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
    ]);
    assert.deepEqual(detectImageFormat(pngHeader), {
      ext: "png",
      mime: "image/png",
    });

    const textBytes = new TextEncoder().encode("<html>not an image</html>");
    assert.equal(detectImageFormat(textBytes), null);
  });
});

describe("Repository flows", () => {
  it("creates users, apps, votes, and top-5 pros/cons with voting accurately", async () => {
    const maker = await upsertOAuthUser({
      provider: "github",
      providerAccountId: "gh-100",
      name: "Alice Maker",
      preferredHandle: "alicemaker",
    });

    const reviewer = await upsertOAuthUser({
      provider: "github",
      providerAccountId: "gh-200",
      name: "Bob Reviewer",
      email: "bob@example.com",
    });

    const thirdUser = await upsertOAuthUser({
      provider: "github",
      providerAccountId: "gh-300",
      name: "Cara Voter",
    });

    const created = await createApp(maker.id, {
      title: "Vibe Canvas",
      tagline: "Collaborative pixel art generator built in one evening",
      description:
        "Draw pixel sprites and export animated GIFs directly in your browser.",
      liveUrl: "https://vibecanvas.example.com",
      repoUrl: "https://github.com/alice/vibecanvas",
      category: "Creative",
      vibeTools: ["Antigravity", "Cursor"],
      promptNotes: "Prompted a custom palette quantizer.",
      screenshots: ["/demo-previews/beatbounce.svg"],
    });

    assert.equal(created.slug, "vibe-canvas");
    assert.equal(created.upvotesCount, 1);
    assert.equal(created.netScore, 1);
    assert.equal(created.userVote, 1);

    // Reviewer downvotes, switches to upvote, then clears vote
    const down = await castVote(created.slug, reviewer.id, -1);
    assert.equal(down?.upvotesCount, 1);
    assert.equal(down?.downvotesCount, 1);
    assert.equal(down?.netScore, 0);

    const up = await castVote(created.slug, reviewer.id, 1);
    assert.equal(up?.upvotesCount, 2);
    assert.equal(up?.downvotesCount, 0);
    assert.equal(up?.netScore, 2);

    const cleared = await castVote(created.slug, reviewer.id, 0);
    assert.equal(cleared?.upvotesCount, 1);
    assert.equal(cleared?.netScore, 1);

    // Add 7 pros and 6 cons; verify only top-rated 5 of each are returned
    const proIds: string[] = [];
    for (let i = 1; i <= 7; i++) {
      const parsedPoint = createPointSchema.parse({
        kind: "pro",
        body: `Pro feature #${i}`,
      });
      const res = await createAppPoint(created.slug, reviewer.id, parsedPoint);
      assert.ok(res);
      proIds.push(res.pointId);
    }

    // Downvote Pro #1 and Pro #2 so they drop out of top 5, and upvote Pro #7
    await castPointVote(created.slug, proIds[0], maker.id, -1);
    await castPointVote(created.slug, proIds[0], thirdUser.id, -1);
    await castPointVote(created.slug, proIds[1], maker.id, -1);
    await castPointVote(created.slug, proIds[6], maker.id, 1);
    await castPointVote(created.slug, proIds[6], thirdUser.id, 1);

    for (let i = 1; i <= 6; i++) {
      const res = await createAppPoint(created.slug, maker.id, {
        kind: "con",
        body: `Con issue #${i}`,
      });
      assert.ok(res);
    }

    const top = await listTopProsAndCons(created.id, maker.id, maker.id);
    assert.equal(top.totalProsCount, 7);
    assert.equal(top.totalConsCount, 6);
    assert.equal(top.pros.length, 5);
    assert.equal(top.cons.length, 5);
    assert.equal(top.pros[0].id, proIds[6]);
    assert.equal(top.pros[0].netScore, 3);
    assert.equal(
      top.pros.some((p) => p.id === proIds[0]),
      false,
    );

    const fetched = await getAppBySlugOrId(created.slug, maker.id);
    assert.equal(fetched?.prosCount, 7);
    assert.equal(fetched?.consCount, 6);

    // Non-author non-maker cannot delete a point; point author can delete
    const deniedPointDel = await deleteAppPoint(
      created.slug,
      proIds[6],
      thirdUser.id,
    );
    assert.equal(deniedPointDel, null);

    const allowedPointDel = await deleteAppPoint(
      created.slug,
      proIds[6],
      reviewer.id,
    );
    assert.ok(allowedPointDel);
    assert.equal(allowedPointDel.totalProsCount, 6);

    // Filtering by tool & category works
    const filtered = await listApps({
      category: "Creative",
      tool: "Antigravity",
    });
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, created.id);

    // Non-owner cannot delete; owner can delete
    const deniedDelete = await deleteApp(created.slug, reviewer.id);
    assert.equal(deniedDelete, "forbidden");

    const ownerDelete = await deleteApp(created.slug, maker.id);
    assert.equal(ownerDelete, "deleted");
  });

  it("enforces owner and admin permissions for editing and moderating", async () => {
    process.env.ADMIN_HANDLES = "envadmin";

    const maker = await upsertOAuthUser({
      provider: "github",
      providerAccountId: "gh-maker-edit",
      name: "Maker Edit",
      preferredHandle: "makeredit",
    });

    const regularUser = await upsertOAuthUser({
      provider: "github",
      providerAccountId: "gh-regular",
      name: "Regular User",
      preferredHandle: "regularuser",
    });

    const envAdmin = await upsertOAuthUser({
      provider: "github",
      providerAccountId: "gh-env-admin",
      name: "Env Admin",
      preferredHandle: "envadmin",
    });
    assert.equal(envAdmin.role, "admin");

    const dbAdmin = await upsertOAuthUser({
      provider: "github",
      providerAccountId: "gh-db-admin",
      name: "DB Admin",
      preferredHandle: "dbadmin",
    });
    assert.equal(dbAdmin.role, "user");
    const promoted = await setUserRole(dbAdmin.id, "admin");
    assert.equal(promoted?.role, "admin");

    const app = await createApp(maker.id, {
      title: "Original Build",
      tagline: "Initial tagline before edit",
      description: "Initial description with plenty of detail.",
      liveUrl: "https://original.example.com",
      category: "Dev Tools",
      vibeTools: ["Cursor"],
      screenshots: [],
    });

    // Regular non-owner cannot edit
    const forbiddenEdit = await updateApp(app.slug, regularUser.id, {
      title: "Hijacked Title",
      tagline: "Should not succeed",
      description: "Non-owner attempting to edit someone else's app.",
      liveUrl: "https://hijack.example.com",
      category: "Dev Tools",
      vibeTools: ["Cursor"],
      screenshots: [],
    });
    assert.equal(forbiddenEdit.status, "forbidden");

    // Maker can edit their own submission; slug stays stable
    const makerEdit = await updateApp(app.slug, maker.id, {
      title: "Updated Build Title",
      tagline: "Updated tagline by the maker",
      description: "Updated description with refined prompt notes.",
      liveUrl: "https://updated.example.com",
      repoUrl: "https://github.com/example/updated",
      category: "AI & Agents",
      vibeTools: ["Antigravity", "Cursor"],
      promptNotes: "Refined prompts!",
      screenshots: ["/demo-previews/promptdiff.svg"],
    });
    assert.equal(makerEdit.status, "ok");
    if (makerEdit.status === "ok") {
      assert.equal(makerEdit.app.slug, app.slug);
      assert.equal(makerEdit.app.title, "Updated Build Title");
      assert.equal(makerEdit.app.category, "AI & Agents");
    }

    // Admin can edit any user's submission
    const adminEdit = await updateApp(app.slug, envAdmin.id, {
      title: "Admin Curated Title",
      tagline: "Edited cleanly by an admin",
      description: "Admin cleaned up broken links and description.",
      liveUrl: "https://curated.example.com",
      category: "Productivity",
      vibeTools: ["Antigravity"],
      screenshots: [],
    });
    assert.equal(adminEdit.status, "ok");
    if (adminEdit.status === "ok") {
      assert.equal(adminEdit.app.title, "Admin Curated Title");
    }

    // Admin can moderate a pro/con posted by another user and delete any submission
    const pointRes = await createAppPoint(app.slug, regularUser.id, {
      kind: "con",
      body: "Spammy con that needs moderation",
    });
    assert.ok(pointRes);

    const moderated = await deleteAppPoint(app.slug, pointRes.pointId, dbAdmin.id);
    assert.ok(moderated);
    assert.equal(moderated.totalConsCount, 0);

    const adminDelete = await deleteApp(app.slug, dbAdmin.id);
    assert.equal(adminDelete, "deleted");

    delete process.env.ADMIN_HANDLES;
  });

  it("paginates top-voted apps accurately", async () => {
    const maker = await upsertOAuthUser({
      provider: "github",
      providerAccountId: "gh-page-maker",
      name: "Page Maker",
      preferredHandle: "pagemaker",
    });
    const voter1 = await upsertOAuthUser({
      provider: "github",
      providerAccountId: "gh-voter-1",
      name: "Voter One",
    });
    const voter2 = await upsertOAuthUser({
      provider: "github",
      providerAccountId: "gh-voter-2",
      name: "Voter Two",
    });

    const createdApps = [];
    for (let i = 1; i <= 5; i++) {
      const app = await createApp(maker.id, {
        title: `Paged App ${i}`,
        tagline: `Tagline for paged app number ${i}`,
        description:
          "Testing SQL pagination and top-voted sorting across multiple records.",
        liveUrl: `https://app${i}.example.com`,
        category: "Utilities",
        vibeTools: ["Cursor"],
        screenshots: [],
      });
      createdApps.push(app);
    }

    await castVote(createdApps[2].slug, voter1.id, 1);
    await castVote(createdApps[2].slug, voter2.id, 1);
    await castVote(createdApps[4].slug, voter1.id, 1);

    const page1 = await listAppsPaginated({ sort: "top", page: 1, pageSize: 2 });
    assert.equal(page1.pagination.totalItems, 5);
    assert.equal(page1.pagination.totalPages, 3);
    assert.equal(page1.pagination.hasPrevPage, false);
    assert.equal(page1.pagination.hasNextPage, true);
    assert.equal(page1.items.length, 2);
    assert.equal(page1.items[0].slug, createdApps[2].slug);
    assert.equal(page1.items[0].netScore, 3);
    assert.equal(page1.items[1].slug, createdApps[4].slug);
    assert.equal(page1.items[1].netScore, 2);

    const page3 = await listAppsPaginated({ sort: "top", page: 3, pageSize: 2 });
    assert.equal(page3.pagination.page, 3);
    assert.equal(page3.pagination.hasPrevPage, true);
    assert.equal(page3.pagination.hasNextPage, false);
    assert.equal(page3.items.length, 1);

    const stats = await getMakerStats(maker.id);
    assert.equal(stats.totalApps, 5);
    assert.equal(stats.totalNetVotes, 8);
  });
});

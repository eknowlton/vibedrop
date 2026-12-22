import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildWellKnownUrl,
  canAutoApproveGitHubClaim,
  isPublicHttpUrl,
  matchesMetaTagToken,
  matchesWellKnownToken,
} from "../src/lib/claims";
import { createClaimSchema, reviewClaimSchema } from "../src/lib/validation";

describe("Authorship claim verification helpers", () => {
  it("allows instant GitHub claim only for github-authenticated repo owners", () => {
    assert.equal(
      canAutoApproveGitHubClaim(
        { provider: "github", handle: "OctoCat" },
        "https://github.com/octocat/hello-world",
      ),
      true,
    );
    assert.equal(
      canAutoApproveGitHubClaim(
        { provider: "demo", handle: "octocat" },
        "https://github.com/octocat/hello-world",
      ),
      false,
    );
    assert.equal(
      canAutoApproveGitHubClaim(
        { provider: "github", handle: "someone-else" },
        "https://github.com/octocat/hello-world",
      ),
      false,
    );
    assert.equal(
      canAutoApproveGitHubClaim({ provider: "github", handle: "octocat" }, null),
      false,
    );
  });

  it("rejects private, loopback, and non-HTTP URLs for SSRF protection", () => {
    assert.ok(isPublicHttpUrl("https://myapp.example.com/demo"));
    assert.equal(isPublicHttpUrl("http://localhost:3000"), null);
    assert.equal(isPublicHttpUrl("http://127.0.0.1:8080"), null);
    assert.equal(isPublicHttpUrl("http://169.254.169.254/latest/meta-data"), null);
    assert.equal(isPublicHttpUrl("http://10.0.0.5"), null);
    assert.equal(isPublicHttpUrl("http://192.168.1.10"), null);
    assert.equal(isPublicHttpUrl("http://[::1]/"), null);
    assert.equal(isPublicHttpUrl("https://user:pass@example.com"), null);
    assert.equal(isPublicHttpUrl("javascript:alert(1)"), null);
  });

  it("builds .well-known URL from liveUrl origin and matches tokens", () => {
    const url = buildWellKnownUrl("https://coolapp.dev/demo?ref=vibedrop");
    assert.equal(url?.toString(), "https://coolapp.dev/.well-known/vibedrop-verify.txt");

    assert.equal(matchesWellKnownToken("vibedrop-abc123\n", "vibedrop-abc123"), true);
    assert.equal(
      matchesWellKnownToken("# verify\nvibedrop-verify=vibedrop-abc123\n", "vibedrop-abc123"),
      true,
    );
    assert.equal(matchesWellKnownToken("wrong-token", "vibedrop-abc123"), false);
  });

  it("matches HTML meta verification tags regardless of attribute order or quotes", () => {
    const html1 = `<html><head><meta name="vibedrop-verification" content="vibedrop-xyz" /></head></html>`;
    const html2 = `<html><head><META content='vibedrop-xyz' NAME='vibedrop-verification'></head></html>`;
    const htmlWrong = `<html><head><meta name="vibedrop-verification" content="other" /></head></html>`;

    assert.equal(matchesMetaTagToken(html1, "vibedrop-xyz"), true);
    assert.equal(matchesMetaTagToken(html2, "vibedrop-xyz"), true);
    assert.equal(matchesMetaTagToken(htmlWrong, "vibedrop-xyz"), false);
  });

  it("validates claim creation and admin review schemas", () => {
    assert.equal(createClaimSchema.safeParse({ method: "github_owner" }).success, true);
    assert.equal(createClaimSchema.safeParse({ method: "manual" }).success, false);
    assert.equal(
      createClaimSchema.safeParse({
        method: "manual",
        proofNote: "I am the creator, see my X post linked on my profile.",
      }).success,
      true,
    );
    assert.equal(
      reviewClaimSchema.safeParse({ decision: "reject", rejectionReason: "Insufficient proof" })
        .success,
      true,
    );
  });
});

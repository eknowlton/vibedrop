import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getGitHubRepositoryCoordinates } from "../src/lib/github";

describe("GitHub repository URL parsing", () => {
  it("extracts a repository and ignores a .git suffix or subpath", () => {
    assert.deepEqual(
      getGitHubRepositoryCoordinates("https://github.com/acme/awesome-app.git/tree/main"),
      { owner: "acme", repository: "awesome-app" },
    );
  });

  it("accepts github.com URLs only", () => {
    assert.deepEqual(
      getGitHubRepositoryCoordinates("https://www.github.com/acme/project"),
      { owner: "acme", repository: "project" },
    );
    assert.equal(
      getGitHubRepositoryCoordinates("https://gitlab.com/acme/project"),
      null,
    );
    assert.equal(
      getGitHubRepositoryCoordinates("https://github.com.evil.example/acme/project"),
      null,
    );
  });

  it("rejects links that do not identify a safe owner and repository", () => {
    assert.equal(getGitHubRepositoryCoordinates("https://github.com/acme"), null);
    assert.equal(
      getGitHubRepositoryCoordinates("https://github.com/acme/%2Fproject"),
      null,
    );
    assert.equal(
      getGitHubRepositoryCoordinates("https://user:pass@github.com/acme/project"),
      null,
    );
    assert.equal(getGitHubRepositoryCoordinates(null), null);
  });
});

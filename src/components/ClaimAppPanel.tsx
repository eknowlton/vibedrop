"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  BadgeCheck,
  Check,
  Code2,
  Copy,
  FileText,
  Github,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import type { ClaimMethod } from "@/lib/constants";
import type { AppClaim } from "@/lib/types";

interface ClaimAppPanelProps {
  appSlug: string;
  liveUrl: string;
  repoUrl: string | null;
  isClaimed: boolean;
  isCurrentAuthor: boolean;
  isSignedIn: boolean;
  isViewerAdmin: boolean;
  canInstantGitHubClaim: boolean;
  viewerProvider: string | null;
  initialClaims: AppClaim[];
}

function getWellKnownDisplayUrl(liveUrl: string): string {
  try {
    return `${new URL(liveUrl).origin}/.well-known/vibedrop-verify.txt`;
  } catch {
    return "/.well-known/vibedrop-verify.txt";
  }
}

function formatMethodLabel(method: ClaimMethod): string {
  switch (method) {
    case "github_owner":
      return "GitHub repo owner";
    case "well_known":
      return ".well-known file";
    case "meta_tag":
      return "HTML meta tag";
    case "manual":
      return "Manual admin review";
  }
}

export function ClaimAppPanel({
  appSlug,
  liveUrl,
  repoUrl,
  isClaimed,
  isCurrentAuthor,
  isSignedIn,
  isViewerAdmin,
  canInstantGitHubClaim,
  viewerProvider,
  initialClaims,
}: ClaimAppPanelProps) {
  const router = useRouter();
  const [claims, setClaims] = useState<AppClaim[]>(initialClaims);
  const [isOpen, setIsOpen] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState<ClaimMethod>(
    canInstantGitHubClaim && !isClaimed
      ? "github_owner"
      : !isClaimed
        ? "well_known"
        : "manual",
  );
  const [proofNote, setProofNote] = useState("");
  const [rejectionReasons, setRejectionReasons] = useState<Record<string, string>>({});
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const pendingOwnClaim = claims.find((c) => c.status === "pending");
  const latestRejectedOwnClaim = !pendingOwnClaim
    ? claims.find((c) => c.status === "rejected")
    : undefined;
  const adminPendingClaims = isViewerAdmin
    ? claims.filter((c) => c.status === "pending")
    : [];

  async function copyText(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Ignore clipboard failures
    }
  }

  async function handleCreateClaim(method: ClaimMethod) {
    setError(null);
    setSuccessMessage(null);
    setBusyAction(`create:${method}`);
    try {
      const res = await fetch(`/api/apps/${encodeURIComponent(appSlug)}/claims`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method,
          proofNote: method === "manual" ? proofNote : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not submit claim.");
        return;
      }

      if (data.claim) {
        setClaims((prev) => [data.claim as AppClaim, ...prev]);
      }

      if (data.claim?.status === "approved") {
        setSuccessMessage("Authorship verified! You are now the maker of this app.");
        setIsOpen(false);
        router.refresh();
      } else {
        setIsOpen(false);
        setProofNote("");
      }
    } catch {
      setError("Network error while submitting claim.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleVerifyClaim(claimId: string) {
    setError(null);
    setSuccessMessage(null);
    setBusyAction(`verify:${claimId}`);
    try {
      const res = await fetch(
        `/api/apps/${encodeURIComponent(appSlug)}/claims/${encodeURIComponent(claimId)}/verify`,
        { method: "POST" },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Verification failed.");
        return;
      }

      if (data.claim) {
        setClaims((prev) =>
          prev.map((c) => (c.id === claimId ? (data.claim as AppClaim) : c)),
        );
      }
      setSuccessMessage("Ownership verified! You are now the maker of this app.");
      router.refresh();
    } catch {
      setError("Network error while verifying claim.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCancelClaim(claimId: string) {
    setError(null);
    setBusyAction(`cancel:${claimId}`);
    try {
      const res = await fetch(
        `/api/apps/${encodeURIComponent(appSlug)}/claims/${encodeURIComponent(claimId)}`,
        { method: "DELETE" },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not cancel claim.");
        return;
      }
      setClaims((prev) => prev.filter((c) => c.id !== claimId));
    } catch {
      setError("Network error while cancelling claim.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAdminReview(claimId: string, decision: "approve" | "reject") {
    setError(null);
    setSuccessMessage(null);
    setBusyAction(`review:${claimId}:${decision}`);
    try {
      const res = await fetch(
        `/api/apps/${encodeURIComponent(appSlug)}/claims/${encodeURIComponent(claimId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision,
            rejectionReason:
              decision === "reject" ? rejectionReasons[claimId] || undefined : undefined,
          }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Failed to review claim.");
        return;
      }
      if (data.claim) {
        setClaims((prev) =>
          prev.map((c) => (c.id === claimId ? (data.claim as AppClaim) : c)),
        );
      }
      setSuccessMessage(
        decision === "approve"
          ? "Claim approved and authorship transferred."
          : "Claim rejected.",
      );
      router.refresh();
    } catch {
      setError("Network error while reviewing claim.");
    } finally {
      setBusyAction(null);
    }
  }

  const showClaimTrigger = !isCurrentAuthor;
  const showAdminQueue = isViewerAdmin && adminPendingClaims.length > 0;

  if (!showClaimTrigger && !showAdminQueue && !successMessage) {
    return null;
  }

  return (
    <div className="space-y-4">
      {successMessage && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{successMessage}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-rose-300 hover:text-white"
            aria-label="Dismiss error"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {showAdminQueue && (
        <section className="space-y-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
            <ShieldAlert className="h-4 w-4" />
            <span>Pending Authorship Claims (Admin Review)</span>
          </div>
          <div className="space-y-3">
            {adminPendingClaims.map((claim) => (
              <div
                key={claim.id}
                className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div>
                    <span className="font-semibold text-white">
                      {claim.claimant.name}
                    </span>{" "}
                    <span className="text-zinc-400">@{claim.claimant.handle}</span>
                    <span className="ml-2 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-xs text-zinc-300">
                      {formatMethodLabel(claim.method)}
                    </span>
                  </div>
                </div>
                {claim.proofNote && (
                  <p className="whitespace-pre-wrap text-sm text-zinc-300">
                    {claim.proofNote}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    placeholder="Optional rejection reason..."
                    value={rejectionReasons[claim.id] ?? ""}
                    onChange={(e) =>
                      setRejectionReasons((prev) => ({
                        ...prev,
                        [claim.id]: e.target.value,
                      }))
                    }
                    className="min-w-[200px] flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleAdminReview(claim.id, "approve")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleAdminReview(claim.id, "reject")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {showClaimTrigger && !isSignedIn && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 px-4 py-3 text-sm text-zinc-400">
          <span>Did you build this app?</span>
          <Link
            href="/signin"
            className="inline-flex items-center gap-1.5 font-semibold text-violet-300 transition hover:text-violet-200"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Sign in to claim authorship</span>
          </Link>
        </div>
      )}

      {showClaimTrigger && isSignedIn && pendingOwnClaim && (
        <section className="space-y-3 rounded-2xl border border-violet-500/30 bg-violet-500/5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldCheck className="h-4 w-4 text-violet-400" />
              <span>
                Pending Authorship Claim ({formatMethodLabel(pendingOwnClaim.method)})
              </span>
            </div>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => handleCancelClaim(pendingOwnClaim.id)}
              className="text-xs font-medium text-zinc-400 transition hover:text-rose-300 disabled:opacity-50"
            >
              Cancel claim
            </button>
          </div>

          {pendingOwnClaim.method === "well_known" && pendingOwnClaim.verificationToken && (
            <div className="space-y-3 text-sm text-zinc-300">
              <p>
                Host a plain-text file at{" "}
                <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-xs text-violet-300">
                  {getWellKnownDisplayUrl(liveUrl)}
                </code>{" "}
                containing this token:
              </p>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-200">
                <span className="truncate">{pendingOwnClaim.verificationToken}</span>
                <button
                  type="button"
                  onClick={() =>
                    copyText("wk-token", pendingOwnClaim.verificationToken!)
                  }
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-zinc-700 px-2 py-1 text-xs text-zinc-300 hover:text-white"
                >
                  {copiedKey === "wk-token" ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copiedKey === "wk-token" ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleVerifyClaim(pendingOwnClaim.id)}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-violet-500 disabled:opacity-50"
              >
                {busyAction === `verify:${pendingOwnClaim.id}` && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Verify file now</span>
              </button>
            </div>
          )}

          {pendingOwnClaim.method === "meta_tag" && pendingOwnClaim.verificationToken && (
            <div className="space-y-3 text-sm text-zinc-300">
              <p>
                Add this meta tag inside{" "}
                <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-xs text-violet-300">
                  &lt;head&gt;
                </code>{" "}
                on{" "}
                <span className="font-medium text-white">{liveUrl}</span>:
              </p>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-200">
                <span className="truncate">
                  {`<meta name="vibedrop-verification" content="${pendingOwnClaim.verificationToken}" />`}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      "meta-tag",
                      `<meta name="vibedrop-verification" content="${pendingOwnClaim.verificationToken}" />`,
                    )
                  }
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-zinc-700 px-2 py-1 text-xs text-zinc-300 hover:text-white"
                >
                  {copiedKey === "meta-tag" ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copiedKey === "meta-tag" ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleVerifyClaim(pendingOwnClaim.id)}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-violet-500 disabled:opacity-50"
              >
                {busyAction === `verify:${pendingOwnClaim.id}` && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Verify meta tag now</span>
              </button>
            </div>
          )}

          {pendingOwnClaim.method === "manual" && (
            <div className="space-y-1 text-sm text-zinc-300">
              <p>Your claim is queued for admin review.</p>
              {pendingOwnClaim.proofNote && (
                <p className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-2.5 text-xs text-zinc-400">
                  Note: {pendingOwnClaim.proofNote}
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {showClaimTrigger && isSignedIn && !pendingOwnClaim && (
        <div className="space-y-3">
          {latestRejectedOwnClaim && (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 px-4 py-3 text-xs text-zinc-400">
              Your previous claim ({formatMethodLabel(latestRejectedOwnClaim.method)}) was
              rejected
              {latestRejectedOwnClaim.rejectionReason
                ? `: "${latestRejectedOwnClaim.rejectionReason}"`
                : "."}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 px-4 py-3">
            <span className="text-sm text-zinc-400">
              {isClaimed
                ? "Need to dispute ownership of this app?"
                : "Did you build this app?"}
            </span>
            <button
              type="button"
              onClick={() => setIsOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-violet-500/60 hover:text-white"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-violet-400" />
              <span>{isOpen ? "Close" : "Claim authorship"}</span>
            </button>
          </div>

          {isOpen && (
            <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-white">
                  Verify you are the maker
                </h3>
                <p className="text-xs text-zinc-400">
                  Choose a verification method to transfer authorship to your account.
                </p>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {!isClaimed && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedMethod("github_owner")}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                        selectedMethod === "github_owner"
                          ? "border-violet-500 bg-violet-500/10 text-white"
                          : "border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700"
                      }`}
                    >
                      <Github className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                      <div>
                        <div className="text-xs font-semibold">
                          GitHub Repo Owner
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          Instant if your GitHub handle owns the linked repo
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedMethod("well_known")}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                        selectedMethod === "well_known"
                          ? "border-violet-500 bg-violet-500/10 text-white"
                          : "border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700"
                      }`}
                    >
                      <FileText className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                      <div>
                        <div className="text-xs font-semibold">
                          .well-known File
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          Host a verification token on your live domain
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedMethod("meta_tag")}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                        selectedMethod === "meta_tag"
                          ? "border-violet-500 bg-violet-500/10 text-white"
                          : "border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700"
                      }`}
                    >
                      <Code2 className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                      <div>
                        <div className="text-xs font-semibold">
                          HTML Meta Tag
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          Add a meta tag to your live app&apos;s HTML
                        </div>
                      </div>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedMethod("manual")}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                    selectedMethod === "manual"
                      ? "border-violet-500 bg-violet-500/10 text-white"
                      : "border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700"
                  }`}
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                  <div>
                    <div className="text-xs font-semibold">
                      Manual Admin Review
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Submit proof for a moderator to review
                    </div>
                  </div>
                </button>
              </div>

              {selectedMethod === "github_owner" && (
                <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 text-xs text-zinc-300">
                  {canInstantGitHubClaim ? (
                    <>
                      <p>
                        Your signed-in GitHub account matches the owner of{" "}
                        <span className="font-medium text-white">{repoUrl}</span>.
                      </p>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => handleCreateClaim("github_owner")}
                        className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-violet-500 disabled:opacity-50"
                      >
                        {busyAction === "create:github_owner" && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        <span>Claim instantly via GitHub</span>
                      </button>
                    </>
                  ) : (
                    <p className="text-zinc-400">
                      {viewerProvider !== "github"
                        ? "You must sign in with GitHub OAuth to use instant repository owner verification."
                        : !repoUrl
                          ? "This listing does not have a GitHub repository URL. Use Live URL verification or Manual Admin Review."
                          : "Your GitHub handle does not match the owner of the linked repository. Use Live URL verification or Manual Admin Review."}
                    </p>
                  )}
                </div>
              )}

              {(selectedMethod === "well_known" || selectedMethod === "meta_tag") && (
                <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 text-xs text-zinc-300">
                  <p>
                    {selectedMethod === "well_known"
                      ? `We'll generate a token for you to place at ${getWellKnownDisplayUrl(liveUrl)}.`
                      : `We'll generate a token for you to add as a <meta> tag on ${liveUrl}.`}
                  </p>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleCreateClaim(selectedMethod)}
                    className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-violet-500 disabled:opacity-50"
                  >
                    {busyAction === `create:${selectedMethod}` && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>Generate verification token</span>
                  </button>
                </div>
              )}

              {selectedMethod === "manual" && (
                <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
                  <textarea
                    rows={3}
                    value={proofNote}
                    onChange={(e) => setProofNote(e.target.value)}
                    placeholder="Explain how an admin can verify you built this (e.g., link to your announcement post, org membership, or domain contact)..."
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={busyAction !== null || proofNote.trim().length < 10}
                    onClick={() => handleCreateClaim("manual")}
                    className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-violet-500 disabled:opacity-50"
                  >
                    {busyAction === "create:manual" && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>Submit for admin review</span>
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import { Github, Sparkles } from "lucide-react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { AuthProviderStatus } from "@/auth";

interface SignInPanelProps {
  providers: AuthProviderStatus;
  callbackUrl: string;
}

const DEMO_PERSONAS = [
  { handle: "mayavibes", name: "Maya Lin" },
  { handle: "devonships", name: "Devon Brooks" },
  { handle: "alexbuilder", name: "Alex Rivera" },
];

export function SignInPanel({ providers, callbackUrl }: SignInPanelProps) {
  const router = useRouter();
  const [handle, setHandle] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleDemoSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (handle.trim().length < 2) {
      setError("Pick a handle with at least 2 characters.");
      return;
    }
    setBusy(true);
    try {
      const res = await signIn("demo", {
        handle: handle.trim(),
        name: name.trim() || handle.trim(),
        redirect: false,
        callbackUrl,
      });
      if (res?.error) {
        setError("Could not sign in with that handle.");
      } else {
        router.push(res?.url || callbackUrl);
        router.refresh();
      }
    } catch {
      setError("Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function quickDemo(persona: { handle: string; name: string }) {
    setBusy(true);
    await signIn("demo", {
      handle: persona.handle,
      name: persona.name,
      redirect: true,
      callbackUrl,
    });
  }

  return (
    <div className="mx-auto max-w-md space-y-6 rounded-3xl border border-zinc-800 bg-zinc-900/70 p-5 shadow-2xl sm:p-8">
      <div className="space-y-2 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white">
          <Sparkles className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Join VibeDrop
        </h1>
        <p className="text-sm text-zinc-400">
          Sign in with GitHub to share your vibe-coded apps, vote, and rate
          pros &amp; cons.
        </p>
      </div>

      <div className="space-y-3">
        {providers.github ? (
          <button
            type="button"
            onClick={() => signIn("github", { callbackUrl })}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-3 text-sm font-bold text-zinc-950 transition hover:bg-zinc-200"
          >
            <Github className="h-4.5 w-4.5" />
            <span>Continue with GitHub</span>
          </button>
        ) : (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
            <p className="font-semibold">GitHub OAuth keys not configured yet</p>
            <p className="mt-1 text-amber-200/80">
              Add <code className="rounded bg-black/30 px-1">AUTH_GITHUB_ID</code>{" "}
              and{" "}
              <code className="rounded bg-black/30 px-1">AUTH_GITHUB_SECRET</code>{" "}
              in <code className="rounded bg-black/30 px-1">.env.local</code> to
              enable live GitHub OAuth sign-in.
            </p>
          </div>
        )}
      </div>

      {providers.demo && (
        <div className="space-y-4 border-t border-zinc-800 pt-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Preview / Dev Sign-In
            </span>
            <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
              Local testing
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {DEMO_PERSONAS.map((p) => (
              <button
                key={p.handle}
                type="button"
                disabled={busy}
                onClick={() => quickDemo(p)}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs font-medium text-zinc-300 transition hover:border-violet-500 hover:text-white"
              >
                @{p.handle}
              </button>
            ))}
          </div>

          <form onSubmit={handleDemoSubmit} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Handle
              </label>
              <input
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="yourhandle"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-base text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none sm:py-2 sm:text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Display Name (optional)
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your Name"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-base text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none sm:py-2 sm:text-sm"
              />
            </div>

            {error && <p className="text-xs text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] w-full rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:opacity-60"
            >
              {busy ? "Signing in..." : "Continue with Preview Handle"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

"use client";

import { ImagePlus, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  APP_CATEGORIES,
  VIBE_TOOLS,
  type AppCategory,
  type VibeTool,
} from "@/lib/constants";
import { trackEvent } from "@/lib/analytics";
import type { AppListing } from "@/lib/types";

interface SubmitAppFormProps {
  mode?: "create" | "edit";
  initialApp?: AppListing;
}

export function SubmitAppForm({
  mode = "create",
  initialApp,
}: SubmitAppFormProps) {
  const isEdit = mode === "edit" && Boolean(initialApp);
  const router = useRouter();
  const [title, setTitle] = useState(initialApp?.title ?? "");
  const [tagline, setTagline] = useState(initialApp?.tagline ?? "");
  const [liveUrl, setLiveUrl] = useState(initialApp?.liveUrl ?? "");
  const [repoUrl, setRepoUrl] = useState(initialApp?.repoUrl ?? "");
  const [category, setCategory] = useState<AppCategory>(
    initialApp?.category ?? "AI & Agents",
  );
  const [vibeTools, setVibeTools] = useState<VibeTool[]>(
    initialApp?.vibeTools ?? ["Antigravity"],
  );
  const [description, setDescription] = useState(initialApp?.description ?? "");
  const [promptNotes, setPromptNotes] = useState(
    initialApp?.promptNotes ?? "",
  );
  const [screenshots, setScreenshots] = useState<string[]>(
    initialApp?.screenshots ?? [],
  );
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleTool(tool: VibeTool) {
    setVibeTools((prev) => {
      if (prev.includes(tool)) {
        return prev.filter((t) => t !== tool);
      }
      if (prev.length >= 4) return prev;
      return [...prev, tool];
    });
  }

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setError(null);
    setUploading(true);
    try {
      const remainingSlots = 4 - screenshots.length;
      const toUpload = Array.from(files).slice(0, remainingSlots);

      for (const file of toUpload) {
        const formData = new FormData();
        formData.append("file", file);

        const res = await fetch("/api/uploads", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Screenshot upload failed");
        }
        setScreenshots((prev) => [...prev, data.url]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  function addScreenshotUrl() {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    if (screenshots.length >= 4) {
      setError("Up to 4 screenshots allowed.");
      return;
    }
    setScreenshots((prev) => [...prev, trimmed]);
    setImageUrlInput("");
  }

  function removeScreenshot(index: number) {
    setScreenshots((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (vibeTools.length === 0) {
      setError("Select at least one AI tool you used to vibe this app.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isEdit
        ? `/api/apps/${encodeURIComponent(initialApp!.slug)}`
        : "/api/apps";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          tagline,
          liveUrl,
          repoUrl,
          category,
          vibeTools,
          description,
          promptNotes,
          screenshots,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const fieldErrors = data.details
          ? Object.values(data.details).flat().join(" • ")
          : null;
        throw new Error(fieldErrors || data.error || "Submission failed");
      }

      trackEvent("app_submission", {
        submission_type: isEdit ? "edit" : "new",
      });
      router.push(`/apps/${data.app.slug}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save app");
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6 rounded-3xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-8"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
            App Name *
          </label>
          <input
            type="text"
            required
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. PromptDiff Studio"
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-base text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none sm:text-sm"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
            One-line Tagline *
          </label>
          <input
            type="text"
            required
            maxLength={140}
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            placeholder="What does it do in one punchy sentence?"
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-base text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none sm:text-sm"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
            Live App / Demo URL *
          </label>
          <input
            type="url"
            required
            value={liveUrl}
            onChange={(e) => setLiveUrl(e.target.value)}
            placeholder="https://your-app.vercel.app"
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-base text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none sm:text-sm"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
            Source Repo URL (optional)
          </label>
          <input
            type="url"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
            placeholder="https://github.com/you/repo"
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-base text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none sm:text-sm"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
            Category *
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as AppCategory)}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-base text-white focus:border-violet-500 focus:outline-none sm:text-sm"
          >
            {APP_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label className="mb-2 block text-sm font-semibold text-zinc-200">
            Vibe-Coding Stack (pick 1–4 tools) *
          </label>
          <div className="flex flex-wrap gap-2">
            {VIBE_TOOLS.map((tool) => {
              const selected = vibeTools.includes(tool);
              return (
                <button
                  key={tool}
                  type="button"
                  onClick={() => toggleTool(tool)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    selected
                      ? "border-violet-500 bg-violet-600/25 text-violet-200"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                  }`}
                >
                  {tool}
                </button>
              );
            })}
          </div>
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-sm font-semibold text-zinc-200">
            What did you build? *
          </label>
          <textarea
            required
            rows={4}
            maxLength={4000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Share what problem it solves, cool features, or what kind of feedback you want from the community."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-base text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none sm:text-sm"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-zinc-200">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <span>Vibe Story / Prompt Notes (optional)</span>
          </label>
          <textarea
            rows={3}
            maxLength={2500}
            value={promptNotes}
            onChange={(e) => setPromptNotes(e.target.value)}
            placeholder="How did you prompt it? Any wild tricks, favorite prompts, or lessons learned?"
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-base text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none sm:text-sm"
          />
        </div>

        <div className="sm:col-span-2 space-y-3">
          <label className="block text-sm font-semibold text-zinc-200">
            Screenshots / Preview Images (up to 4)
          </label>

          <div className="flex flex-col gap-3 sm:flex-row">
            <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:border-violet-500 hover:text-white">
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ImagePlus className="h-4 w-4 text-violet-400" />
              )}
              <span>{uploading ? "Uploading..." : "Upload PNG / JPG / WebP"}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                multiple
                disabled={uploading || screenshots.length >= 4}
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <div className="flex flex-1 gap-2">
              <input
                type="url"
                value={imageUrlInput}
                onChange={(e) => setImageUrlInput(e.target.value)}
                placeholder="Or paste an image URL (https://...)"
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-base text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none sm:text-sm"
              />
              <button
                type="button"
                onClick={addScreenshotUrl}
                disabled={screenshots.length >= 4}
                className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-semibold text-white transition hover:bg-zinc-700 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
          </div>

          {screenshots.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {screenshots.map((src, idx) => (
                <div
                  key={`${src}-${idx}`}
                  className="group relative aspect-video overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950"
                >
                  <img
                    src={src}
                    alt={`Preview ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeScreenshot(idx)}
                    aria-label="Remove screenshot"
                    className="absolute right-1.5 top-1.5 rounded-lg bg-black/75 p-1 text-zinc-200 opacity-90 transition hover:bg-rose-600 hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      <div className="flex flex-col-reverse items-stretch justify-end gap-3 border-t border-zinc-800 pt-5 sm:flex-row sm:items-center">
        {isEdit && (
          <button
            type="button"
            onClick={() => router.push(`/apps/${initialApp!.slug}`)}
            className="min-h-[44px] rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm font-semibold text-zinc-300 transition hover:border-zinc-500 hover:text-white"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting || uploading}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-violet-600/25 transition hover:bg-violet-500 disabled:opacity-60"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>
            {submitting
              ? isEdit
                ? "Saving..."
                : "Shipping..."
              : isEdit
                ? "Save Changes"
                : "Publish to VibeDrop"}
          </span>
        </button>
      </div>
    </form>
  );
}

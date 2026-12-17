import { z } from "zod";
import { APP_CATEGORIES, POINT_KINDS, VIBE_TOOLS } from "./constants";

function isSafeHttpOrRelativeImageUrl(val: string): boolean {
  if (val.startsWith("/api/uploads/") || val.startsWith("/demo-previews/")) {
    return true;
  }
  try {
    const parsed = new URL(val);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export const httpUrlSchema = z
  .string()
  .trim()
  .url("Must be a valid URL including https://")
  .refine((val) => {
    try {
      const u = new URL(val);
      return u.protocol === "https:" || u.protocol === "http:";
    } catch {
      return false;
    }
  }, "URL must use http:// or https://");

export const optionalHttpUrlSchema = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined))
  .pipe(httpUrlSchema.optional());

export const screenshotUrlSchema = z
  .string()
  .trim()
  .refine(isSafeHttpOrRelativeImageUrl, "Invalid screenshot URL");

export const createAppSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters")
    .max(80, "Title must be 80 characters or fewer"),
  tagline: z
    .string()
    .trim()
    .min(8, "Tagline must be at least 8 characters")
    .max(140, "Tagline must be 140 characters or fewer"),
  description: z
    .string()
    .trim()
    .min(20, "Tell people a bit more about what it does (20+ chars)")
    .max(4000, "Description must be 4000 characters or fewer"),
  liveUrl: httpUrlSchema,
  repoUrl: optionalHttpUrlSchema,
  category: z.enum(APP_CATEGORIES),
  vibeTools: z
    .array(z.enum(VIBE_TOOLS))
    .min(1, "Pick at least one AI tool you vibed this with")
    .max(4, "Pick up to 4 AI tools"),
  promptNotes: z
    .string()
    .trim()
    .max(2500, "Vibe story / prompt notes must be 2500 characters or fewer")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  screenshots: z
    .array(screenshotUrlSchema)
    .max(4, "Up to 4 screenshots allowed")
    .default([]),
});

export const voteSchema = z.object({
  value: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
});

export const createPointSchema = z.object({
  kind: z.enum(POINT_KINDS),
  body: z
    .string()
    .trim()
    .min(4, "Must be at least 4 characters")
    .max(220, "Keep each pro/con concise (220 characters or fewer)"),
});

export type CreateAppInput = z.infer<typeof createAppSchema>;
export type CreatePointInput = z.infer<typeof createPointSchema>;

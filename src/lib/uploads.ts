import crypto from "node:crypto";
import path from "node:path";
import { ensureDbSchema } from "./db";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_DB_FALLBACK_BYTES = 2 * 1024 * 1024; // 2MB when stored in SQL fallback

const ALLOWED_TYPES: Record<string, { ext: string; mime: string }> = {
  png: { ext: "png", mime: "image/png" },
  jpg: { ext: "jpg", mime: "image/jpeg" },
  webp: { ext: "webp", mime: "image/webp" },
  gif: { ext: "gif", mime: "image/gif" },
};

interface R2LikeBucket {
  put(
    key: string,
    value: ArrayBuffer | Uint8Array,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<unknown>;
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
}

async function getR2Bucket(): Promise<R2LikeBucket | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const ctx = await getCloudflareContext({ async: true });
    const bucket = (ctx?.env as { UPLOADS_BUCKET?: R2LikeBucket } | undefined)
      ?.UPLOADS_BUCKET;
    return bucket ?? null;
  } catch {
    return null;
  }
}

function isLocalFileStorageMode(): boolean {
  const dbUrl = process.env.DATABASE_URL?.trim() || "file:./data/vibedrop.db";
  return dbUrl.startsWith("file:");
}

export function getUploadDir(): string {
  const configured = process.env.UPLOAD_DIR?.trim() || "./data/uploads";
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), configured);
}

export function detectImageFormat(
  buf: Uint8Array,
): { ext: string; mime: string } | null {
  if (buf.length < 12) return null;

  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return ALLOWED_TYPES.png;
  }

  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return ALLOWED_TYPES.jpg;
  }

  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return ALLOWED_TYPES.gif;
  }

  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return ALLOWED_TYPES.webp;
  }

  return null;
}

export function getMimeTypeForFilename(filename: string): string | null {
  const match = /^[a-f0-9-]+\.(png|jpg|webp|gif)$/i.exec(filename);
  if (!match) return null;
  const ext = match[1].toLowerCase();
  return ALLOWED_TYPES[ext]?.mime ?? null;
}

export async function saveUploadedImage(
  file: File,
): Promise<{ url: string; filename: string }> {
  if (file.size === 0) {
    throw new Error("File is empty");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("Image must be 5MB or smaller");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const format = detectImageFormat(bytes);
  if (!format) {
    throw new Error("Only PNG, JPG, WebP, or GIF images are supported");
  }

  const filename = `${crypto.randomUUID()}.${format.ext}`;

  const bucket = await getR2Bucket();
  if (bucket) {
    await bucket.put(filename, bytes, {
      httpMetadata: { contentType: format.mime },
    });
    return { url: `/api/uploads/${filename}`, filename };
  }

  if (isLocalFileStorageMode()) {
    const fs = await import("node:fs/promises");
    const dir = getUploadDir();
    await fs.mkdir(dir, { recursive: true });
    const targetPath = path.join(/*turbopackIgnore: true*/ dir, filename);
    await fs.writeFile(targetPath, bytes);
    return { url: `/api/uploads/${filename}`, filename };
  }

  if (bytes.byteLength > MAX_DB_FALLBACK_BYTES) {
    throw new Error(
      "Image must be 2MB or smaller (or configure Cloudflare R2 for 5MB uploads)",
    );
  }

  const db = await ensureDbSchema();
  await db.execute({
    sql: "INSERT INTO uploaded_images (filename, mime, data, created_at) VALUES (?, ?, ?, ?)",
    args: [filename, format.mime, bytes, new Date().toISOString()],
  });
  return { url: `/api/uploads/${filename}`, filename };
}

export async function readUploadedImage(
  filename: string,
): Promise<{ data: Uint8Array; mime: string } | null> {
  const safeName = path.basename(filename);
  const mime = getMimeTypeForFilename(safeName);
  if (!mime || safeName !== filename) {
    return null;
  }

  const bucket = await getR2Bucket();
  if (bucket) {
    const obj = await bucket.get(safeName);
    if (obj) {
      return { data: new Uint8Array(await obj.arrayBuffer()), mime };
    }
  }

  if (isLocalFileStorageMode()) {
    try {
      const fs = await import("node:fs/promises");
      const filePath = path.join(/*turbopackIgnore: true*/ getUploadDir(), safeName);
      const data = await fs.readFile(filePath);
      return { data: new Uint8Array(data), mime };
    } catch {
      return null;
    }
  }

  const db = await ensureDbSchema();
  const res = await db.execute({
    sql: "SELECT data, mime FROM uploaded_images WHERE filename = ? LIMIT 1",
    args: [safeName],
  });
  const row = res.rows[0];
  if (!row || !row.data) return null;

  const rawData = row.data;
  let bytes: Uint8Array;
  if (rawData instanceof Uint8Array) {
    bytes = rawData;
  } else if (rawData instanceof ArrayBuffer) {
    bytes = new Uint8Array(rawData);
  } else if (ArrayBuffer.isView(rawData)) {
    bytes = new Uint8Array(
      rawData.buffer,
      rawData.byteOffset,
      rawData.byteLength,
    );
  } else {
    return null;
  }
  return { data: bytes, mime: String(row.mime || mime) };
}

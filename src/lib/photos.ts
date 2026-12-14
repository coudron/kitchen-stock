import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, put } from "@vercel/blob";

const LOCAL_DIR = path.join(process.cwd(), "public", "uploads");
const LOCAL_PREFIX = "/uploads/";

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

export function isSupportedPhoto(type: string) {
  return type in EXTENSIONS;
}

/**
 * Stores an item photo and returns its URL. Uses Vercel Blob when a token is
 * configured, otherwise falls back to public/uploads for local development.
 */
export async function savePhoto(file: File): Promise<string> {
  const name = `${randomUUID()}.${EXTENSIONS[file.type]}`;

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`items/${name}`, file, { access: "public", contentType: file.type });
    return blob.url;
  }

  if (process.env.VERCEL) {
    throw new Error("Photo storage is not configured. Add a Vercel Blob store to this project.");
  }

  await mkdir(LOCAL_DIR, { recursive: true });
  await writeFile(path.join(LOCAL_DIR, name), Buffer.from(await file.arrayBuffer()));
  return `${LOCAL_PREFIX}${name}`;
}

/** Best-effort cleanup of a photo that is no longer referenced. */
export async function deletePhoto(url: string | null | undefined) {
  if (!url) return;
  try {
    if (url.startsWith(LOCAL_PREFIX)) {
      await unlink(path.join(LOCAL_DIR, path.basename(url)));
    } else if (process.env.BLOB_READ_WRITE_TOKEN && isBlobUrl(url)) {
      await del(url);
    }
  } catch {
    // A leftover file is harmless; never fail a save because cleanup failed.
  }
}

function isBlobUrl(url: string) {
  try {
    return new URL(url).hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}

/** Only accept photo URLs that our own upload endpoint could have produced. */
export function isOwnPhotoUrl(url: string) {
  return (url.startsWith(LOCAL_PREFIX) && !url.includes("..")) || isBlobUrl(url);
}

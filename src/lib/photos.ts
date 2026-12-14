import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { BlobError, del, get, put } from "@vercel/blob";
import { isKnownImageUrl } from "./store-sites";

const LOCAL_DIR = path.join(process.cwd(), "public", "uploads");
const LOCAL_PREFIX = "/uploads/";
/** Photos in a private Blob store are served by our own route, which reads them with the token. */
const PRIVATE_PREFIX = "/api/photos/";
const PHOTO_PATHNAME = /^items\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

type BlobAccess = "public" | "private";
/** Whether the Blob store is public or private. Learned from the first upload that succeeds. */
let blobAccess: BlobAccess | null = null;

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
    // A store is created as either public or private and rejects uploads of the other kind,
    // so try the kind that worked last time (private first) and fall back to the other.
    const first: BlobAccess = blobAccess ?? "private";
    const second: BlobAccess = first === "private" ? "public" : "private";
    try {
      return await putPhoto(name, file, first);
    } catch (error) {
      if (!(error instanceof BlobError)) throw error;
      try {
        return await putPhoto(name, file, second);
      } catch {
        throw error;
      }
    }
  }

  if (process.env.VERCEL) {
    throw new Error("Photo storage is not configured. Add a Vercel Blob store to this project.");
  }

  await mkdir(LOCAL_DIR, { recursive: true });
  await writeFile(path.join(LOCAL_DIR, name), Buffer.from(await file.arrayBuffer()));
  return `${LOCAL_PREFIX}${name}`;
}

async function putPhoto(name: string, file: File, access: BlobAccess) {
  const blob = await put(`items/${name}`, file, { access, contentType: file.type });
  blobAccess = access;
  return access === "private" ? `${PRIVATE_PREFIX}${blob.pathname}` : blob.url;
}

/** The Blob pathname behind one of our private photo URLs, or null if the URL is not one. */
function privatePathname(url: string) {
  if (!url.startsWith(PRIVATE_PREFIX)) return null;
  const pathname = url.slice(PRIVATE_PREFIX.length);
  return PHOTO_PATHNAME.test(pathname) ? pathname : null;
}

/**
 * Reads a photo from a private Blob store for the /api/photos route. Returns
 * null when the path is not one of ours or the photo no longer exists.
 */
export async function readPrivatePhoto(pathname: string, ifNoneMatch?: string) {
  if (!process.env.BLOB_READ_WRITE_TOKEN || !PHOTO_PATHNAME.test(pathname)) return null;
  return get(pathname, { access: "private", ifNoneMatch });
}

/**
 * Copies a product photo from a store's image server into our own storage and
 * returns the new URL, or null when the image cannot be used. Only the image
 * hosts of the known store websites are ever contacted.
 */
export async function savePhotoFromUrl(url: string, signal?: AbortSignal): Promise<string | null> {
  if (!isKnownImageUrl(url)) return null;
  try {
    const timeout = AbortSignal.timeout(10_000);
    const response = await fetch(sizedImageUrl(url), {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: { Accept: "image/jpeg,image/png,image/webp" },
    });
    if (!response.ok || !isKnownImageUrl(response.url)) return null;
    const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!isSupportedPhoto(type)) return null;
    if (Number(response.headers.get("content-length") ?? 0) > MAX_PHOTO_BYTES) return null;
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_PHOTO_BYTES) return null;
    return await savePhoto(new File([bytes], "product", { type }));
  } catch (err) {
    console.error("Could not copy product photo", url, err);
    return null;
  }
}

/**
 * Amazon's image server (used by Whole Foods) hands out tall, full-size originals.
 * Ask for a 1000px square instead, padded with white so nothing is cropped in a square tile.
 */
function sizedImageUrl(url: string) {
  const parsed = new URL(url);
  if (parsed.hostname !== "m.media-amazon.com") return url;
  const match = parsed.pathname.match(/^(\/images\/I\/[A-Za-z0-9+%-]+)\.[^/]*$/);
  return match ? `${parsed.origin}${match[1]}._SR1000,1000_.jpg` : url;
}

/** Best-effort cleanup of a photo that is no longer referenced. */
export async function deletePhoto(url: string | null | undefined) {
  if (!url) return;
  try {
    if (url.startsWith(LOCAL_PREFIX)) {
      await unlink(path.join(LOCAL_DIR, path.basename(url)));
    } else if (process.env.BLOB_READ_WRITE_TOKEN) {
      const target = privatePathname(url) ?? (isBlobUrl(url) ? url : null);
      if (target) await del(target);
    }
  } catch {
    // A leftover file is harmless; never fail a save because cleanup failed.
  }
}

/** A photo in a public Blob store, addressed by its public URL. */
function isBlobUrl(url: string) {
  try {
    return new URL(url).hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}

/** Only accept photo URLs that our own upload endpoint could have produced. */
export function isOwnPhotoUrl(url: string) {
  return (url.startsWith(LOCAL_PREFIX) && !url.includes("..")) || privatePathname(url) !== null || isBlobUrl(url);
}

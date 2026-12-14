import { compressImage } from "./compress-image";

/** Shrinks a photo in the browser, uploads it and returns its URL. Throws with a message fit to show. */
export async function uploadPhoto(file: File): Promise<string> {
  const fallback = "The photo could not be uploaded.";
  const body = new FormData();
  body.append("file", await compressImage(file));
  const response = await fetch("/api/upload", { method: "POST", body }).catch(() => null);
  const result = (await response?.json().catch(() => null)) as { url?: string; error?: string } | null;
  if (!response?.ok || !result?.url) throw new Error(result?.error ?? fallback);
  return result.url;
}

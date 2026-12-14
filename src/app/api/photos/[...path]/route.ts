import { readPrivatePhoto } from "@/lib/photos";

/**
 * Serves a photo kept in a private Vercel Blob store. Photo names are random
 * and never reused, so browsers and the image optimizer may cache them for good.
 */
export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const etag = request.headers.get("if-none-match") ?? undefined;

  let photo: Awaited<ReturnType<typeof readPrivatePhoto>>;
  try {
    photo = await readPrivatePhoto(path.join("/"), etag);
  } catch (error) {
    console.error("Could not read photo", error);
    return new Response("The photo could not be loaded.", { status: 502 });
  }
  if (!photo) return new Response("Photo not found.", { status: 404 });

  const headers = {
    ETag: photo.blob.etag,
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  };
  if (photo.statusCode === 304) return new Response(null, { status: 304, headers });
  return new Response(photo.stream, {
    headers: { ...headers, "Content-Type": photo.blob.contentType, "Content-Length": String(photo.blob.size) },
  });
}

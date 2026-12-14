import { NextResponse } from "next/server";
import { isSupportedPhoto, MAX_PHOTO_BYTES, savePhoto } from "@/lib/photos";

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No photo was sent." }, { status: 400 });
  }
  if (!isSupportedPhoto(file.type)) {
    return NextResponse.json({ error: "Photos must be JPEG, PNG or WebP." }, { status: 415 });
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return NextResponse.json({ error: "That photo is too large (4 MB max)." }, { status: 413 });
  }

  try {
    const url = await savePhoto(file);
    return NextResponse.json({ url });
  } catch (err) {
    console.error("Photo upload failed", err);
    const message = err instanceof Error ? err.message : "Upload failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

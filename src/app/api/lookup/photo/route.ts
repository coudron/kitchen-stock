import { NextResponse } from "next/server";
import { z } from "zod";
import { LookupError, saveProductPhoto } from "@/lib/product-lookup";
import { isKnownImageUrl, siteForUrl } from "@/lib/store-sites";

// Usually a second or two. Up to about 20 when the photo has to be read off a Publix page.
export const maxDuration = 120;

const photoInput = z.object({
  imageUrl: z.string().max(600).nullable().default(null),
  pageUrls: z.array(z.string().max(600)).max(4).default([]),
});

/**
 * Copies the photo of the product picked from an AI lookup into our own photo
 * storage. Answers `photoUrl: null` when no photo could be fetched, which is
 * not an error: the person adds their own.
 */
export async function POST(request: Request) {
  const input = photoInput.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json({ ok: false, error: "That photo request could not be read." }, { status: 400 });
  }
  // What comes back from the browser is as untrusted as the lookup itself: known store hosts only.
  const { imageUrl } = input.data;
  const product = {
    imageUrl: imageUrl && isKnownImageUrl(imageUrl) ? imageUrl : null,
    pageUrls: input.data.pageUrls.filter((url) => siteForUrl(url) !== null),
  };

  try {
    return NextResponse.json({ ok: true, photoUrl: await saveProductPhoto(product, request.signal) });
  } catch (error) {
    if (!(error instanceof LookupError)) console.error("Product photo fetch failed", error);
    return NextResponse.json({ ok: false, error: "The photo could not be fetched." }, { status: 502 });
  }
}

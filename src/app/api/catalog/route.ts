import { type NextRequest, NextResponse } from "next/server";
import { searchCatalog } from "@/db/queries";
import { STORE_SITES } from "@/lib/store-sites";

/**
 * Product suggestions for the item form, as the name is typed:
 * /api/catalog?q=kikkoman+soy&sites=publix,wholefoods
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const text = (params.get("q") ?? "").trim().slice(0, 80);
  const wanted = (params.get("sites") ?? "").split(",");
  const siteKeys = STORE_SITES.map((site) => site.key).filter((key) => wanted.includes(key));
  if (text.length < 2 || siteKeys.length === 0) return NextResponse.json({ ok: true, products: [] });

  try {
    return NextResponse.json({ ok: true, products: await searchCatalog(text, siteKeys) });
  } catch (error) {
    console.error("Catalog search failed", error);
    return NextResponse.json({ ok: false, error: "The product search failed." }, { status: 500 });
  }
}

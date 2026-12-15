import { NextResponse } from "next/server";
import { z } from "zod";
import { getItemFormData } from "@/db/queries";
import { LookupError, lookupProduct } from "@/lib/product-lookup";

// A lookup searches the store websites and usually takes 20 to 40 seconds.
export const maxDuration = 120;

const lookupInput = z.object({
  name: z.string().trim().min(2, "Type what the item is first.").max(120),
  brand: z.string().trim().max(80).default(""),
  size: z.string().trim().max(80).default(""),
  storeId: z.number().int().positive().nullable().default(null),
});

/** Lists the products on the household's store websites that an item could be, for the item form. */
export async function POST(request: Request) {
  const input = lookupInput.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { ok: false, error: input.error.issues[0]?.message ?? "That lookup could not be read." },
      { status: 400 },
    );
  }

  try {
    const lists = (await getItemFormData())!;
    const data = await lookupProduct(input.data, { stores: lists.stores, categories: lists.categories }, request.signal);
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    if (error instanceof LookupError) {
      return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
    }
    console.error("Product lookup failed", error);
    return NextResponse.json({ ok: false, error: "The lookup failed. Please try again." }, { status: 500 });
  }
}

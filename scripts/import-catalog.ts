/**
 * Loads each store's product list into `catalog_products`, which the item
 * form's product picker searches. Safe to run again at any time: products are
 * matched on the store's own id, updated in place, and dropped once the store
 * stops listing them. It only ever touches `catalog_products`.
 *
 *   npm run catalog:import            every store in scripts/catalog-sources.ts
 *   npm run catalog:import -- publix  just that one
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config({ path: ".env" });

const BATCH = 1000;

async function main() {
  const { db } = await import("../src/db");
  const { catalogProducts } = await import("../src/db/schema");
  const { isOnSite, isSafeLink, STORE_SITES } = await import("../src/lib/store-sites");
  const { CATALOG_SOURCES } = await import("./catalog-sources");
  const { and, count, eq, lt, sql } = await import("drizzle-orm");

  const wanted = process.argv.slice(2);
  const unknown = wanted.filter((key) => !CATALOG_SOURCES.some((source) => source.site === key));
  if (unknown.length > 0) {
    throw new Error(`No product list for "${unknown.join(", ")}". Known: ${CATALOG_SOURCES.map((s) => s.site).join(", ")}.`);
  }
  const sources = CATALOG_SOURCES.filter((source) => wanted.length === 0 || wanted.includes(source.site));
  console.log(`Database: ${new URL(process.env.DATABASE_URL!).hostname}`);

  for (const source of sources) {
    const site = STORE_SITES.find((candidate) => candidate.key === source.site);
    if (!site) throw new Error(`"${source.site}" is not a store in src/lib/store-sites.ts.`);

    console.log(`${source.reading}…`);
    const seenAt = new Date();
    // Product links end up as tappable links on the item form, so the same checks apply here.
    const byId = new Map(
      (await source.load())
        .filter((product) => isOnSite(product.url, site) && isSafeLink(product.url))
        .map((product) => [product.externalId, product]),
    );
    const rows = [...byId.values()].map((product) => ({
      site: site.key,
      externalId: product.externalId,
      title: product.title.trim().slice(0, 200),
      brand: (product.brand ?? "").trim().slice(0, 80),
      size: (product.size ?? "").trim().slice(0, 80),
      url: product.url,
      lastSeenAt: seenAt,
    }));
    if (rows.length === 0) throw new Error(`${site.label}'s list came back empty. Nothing was changed.`);

    const [{ before }] = await db
      .select({ before: count() })
      .from(catalogProducts)
      .where(eq(catalogProducts.site, site.key));

    for (let start = 0; start < rows.length; start += BATCH) {
      await db
        .insert(catalogProducts)
        .values(rows.slice(start, start + BATCH))
        .onConflictDoUpdate({
          target: [catalogProducts.site, catalogProducts.externalId],
          set: {
            title: sql`excluded.title`,
            brand: sql`excluded.brand`,
            size: sql`excluded.size`,
            url: sql`excluded.url`,
            lastSeenAt: sql`excluded.last_seen_at`,
          },
        });
    }

    // A list that shrank a lot is more likely a failed download than a real clear-out.
    let removed = 0;
    if (rows.length >= before * 0.8) {
      const gone = await db
        .delete(catalogProducts)
        .where(and(eq(catalogProducts.site, site.key), lt(catalogProducts.lastSeenAt, seenAt)))
        .returning({ id: catalogProducts.id });
      removed = gone.length;
    } else {
      console.warn(`${site.label}: only ${rows.length} products this time, ${before} before. Kept the old ones.`);
    }
    console.log(`${site.label}: ${rows.length} products loaded, ${removed} no longer listed and removed.`);
  }
  // Without fresh statistics Postgres can skip the search index after a big load.
  await db.execute(sql`analyze catalog_products`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});

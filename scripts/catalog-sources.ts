/**
 * Where `npm run catalog:import` gets each store's product list. To add a
 * store, write a source whose `site` is that store's `key` in
 * `src/lib/store-sites.ts` and add it to `CATALOG_SOURCES`. Use only lists the
 * store publishes for crawlers (a sitemap, a product feed), never its private
 * search API.
 */
export type CatalogProduct = {
  /** The store's own id for the product. It must stay the same from one import to the next. */
  externalId: string;
  title: string;
  brand?: string;
  size?: string;
  url: string;
};

export type CatalogSource = {
  site: string;
  /** Said while the import runs: "Reading Publix's product sitemap". */
  reading: string;
  load(): Promise<CatalogProduct[]>;
};

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(60_000),
    headers: { Accept: "application/xml,text/xml", "User-Agent": "KitchenStockCatalogImport/1.0" },
  });
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
  return response.text();
}

/** Every <loc> address in a sitemap or sitemap index. */
function sitemapLocations(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((match) => match[1].replaceAll("&amp;", "&"));
}

const SMALL_WORDS = new Set(["a", "an", "and", "for", "in", "of", "on", "or", "the", "to", "with"]);

/** "kikkoman-teriyaki-bbq-and-glaze-sauce" becomes "Kikkoman Teriyaki Bbq and Glaze Sauce". */
function titleFromSlug(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((word, i) => (i > 0 && SMALL_WORDS.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ");
}

/**
 * Publix lists every product page in its sitemap, refreshed daily, as
 * https://www.publix.com/pd/<name>/<id>. The name in the address is all we
 * take, so there is no brand or size, and punctuation is lost ("Boars Head").
 */
const publix: CatalogSource = {
  site: "publix",
  reading: "Reading Publix's product sitemap",
  async load() {
    const index = sitemapLocations(await fetchText("https://www.publix.com/sitemap.xml"));
    const productSitemaps = index.filter((url) => /^https:\/\/www\.publix\.com\/sitemap_products\d*\.xml$/.test(url));
    if (productSitemaps.length === 0) throw new Error("Publix's sitemap no longer lists any product sitemaps.");

    const products: CatalogProduct[] = [];
    for (const sitemap of productSitemaps) {
      for (const url of sitemapLocations(await fetchText(sitemap))) {
        const match = /^https:\/\/www\.publix\.com\/pd\/([a-z0-9-]+)\/([A-Za-z0-9-]+)$/.exec(url);
        if (!match) continue;
        const title = titleFromSlug(match[1]);
        if (title) products.push({ externalId: match[2], title, url });
      }
      // A handful of files, so a pause between them costs nothing and keeps us polite.
      await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
    return products;
  },
};

export const CATALOG_SOURCES: CatalogSource[] = [publix];

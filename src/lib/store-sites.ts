/**
 * The grocery store websites the AI lookup knows how to search. A store on the
 * stock list is matched to its website by name, so "Publix" and "Publix on 5th"
 * both search publix.com.
 */
export type StoreSite = {
  key: string;
  label: string;
  /** Matches the names a household might give this store. */
  match: RegExp;
  /** Registrable domain. Product links must live on it or one of its subdomains. */
  domain: string;
  /** Hosts that serve this site's product photos. */
  imageHosts: string[];
  /** A sentence for the AI about how this site behaves. */
  hint: string;
};

export const STORE_SITES: StoreSite[] = [
  {
    key: "publix",
    label: "Publix",
    match: /publix/i,
    domain: "publix.com",
    imageHosts: ["images.publixcdn.com"],
    hint:
      "Product pages look like https://www.publix.com/pd/<name>/<id>. They can be fetched and show the product photo. Ignore delivery.publix.com pages except as a hint for the package size.",
  },
  {
    key: "wholefoods",
    label: "Whole Foods",
    match: /whole\s*foods/i,
    domain: "wholefoodsmarket.com",
    imageHosts: ["m.media-amazon.com"],
    hint:
      "Product pages look like https://www.wholefoodsmarket.com/grocery/product/<name>-<id>. They usually cannot be fetched: rely on the search results and do not retry.",
  },
];

export function siteForStoreName(name: string): StoreSite | null {
  return STORE_SITES.find((site) => site.match.test(name)) ?? null;
}

function parseHttps(url: string): URL | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed : null;
  } catch {
    return null;
  }
}

/** True when the URL is an https page on the site's own domain. */
export function isOnSite(url: string, site: StoreSite): boolean {
  const host = parseHttps(url)?.hostname.toLowerCase();
  return !!host && (host === site.domain || host.endsWith(`.${site.domain}`));
}

/** True when the URL is an https image on one of the hosts the known sites serve photos from. */
export function isKnownImageUrl(url: string): boolean {
  const host = parseHttps(url)?.hostname.toLowerCase();
  return !!host && STORE_SITES.some((site) => site.imageHosts.includes(host));
}

/** Store links are shown as tappable links, so only plain https URLs are ever accepted. */
export function isSafeLink(url: string): boolean {
  return url.length <= 600 && parseHttps(url) !== null;
}

/** "Publix and Whole Foods" */
export function joinNames(names: string[], conjunction = "and"): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} ${conjunction} ${names[names.length - 1]}`;
}

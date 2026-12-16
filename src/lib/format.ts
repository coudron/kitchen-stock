export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/** "14 hours ago", "3 days ago". */
export function hoursAgo(hours: number) {
  if (hours < 1) return "less than an hour ago";
  return hours < 24 ? `${plural(hours, "hour")} ago` : `${plural(Math.floor(hours / 24), "day")} ago`;
}

/** "Kikkoman · 15 oz", skipping whatever is blank. */
export function itemDetail(brand: string, size: string) {
  return [brand, size].filter(Boolean).join(" · ");
}

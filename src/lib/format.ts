export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/** "Kikkoman · 15 oz", skipping whatever is blank. */
export function itemDetail(brand: string, size: string) {
  return [brand, size].filter(Boolean).join(" · ");
}

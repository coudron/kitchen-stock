/** Longest one-off item, in characters. Recipe lines run longer than item names. */
export const ONE_OFF_MAX_LENGTH = 160;

/** One item per line, without blank lines and the bullets that come along when a recipe is pasted. */
export function splitLines(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•◦–—]\s+|[•◦☐□▢]\s*|\[\s?\]\s*)+/, "").trim())
    .filter(Boolean);
}

const AMOUNT_WORDS = new Set(
  (
    "a an of about cup cups tablespoon tablespoons tbsp tbsps teaspoon teaspoons tsp tsps ounce ounces oz fl " +
    "pound pounds lb lbs g gram grams kg ml l liter liters pint pints quart quarts gallon gallons " +
    "can cans jar jars bottle bottles bag bags box boxes pack packs package packages packet packets " +
    "bunch bunches head heads clove cloves stick sticks slice slices piece pieces pinch dash dozen " +
    "small medium large fresh"
  ).split(" "),
);

/** The words that say what something is: "2 large eggs, beaten" gives "egg". */
function coreWords(text: string) {
  const words: string[] =
    text
      .toLowerCase()
      .replace(/\([^)]*\)/g, " ")
      .replace(/,.*$/, "")
      .replace(/['’]/g, "")
      .match(/[\p{L}\p{N}]+/gu) ?? [];
  const start = words.findIndex((word) => !/^\p{N}/u.test(word) && !AMOUNT_WORDS.has(word));
  if (start === -1) return "";
  return words.slice(start).map((word) => (word.length > 3 ? word.replace(/oes$/, "o").replace(/([^s])s$/, "$1") : word)).join(" ");
}

/**
 * The store department for a one-off item, going by the stock list: the
 * department of the item with the same name, or else of the items whose name
 * ends with it ("milk" for Whole Milk and Non-Fat Milk). Null when nothing
 * matches or the matches disagree: no department is better than a wrong one.
 */
export function guessDepartment(text: string, stock: { name: string; categoryId: number | null }[]) {
  const wanted = coreWords(text);
  if (!wanted) return null;
  const known = stock
    .filter((item) => item.categoryId !== null)
    .map((item) => ({ words: coreWords(item.name), categoryId: item.categoryId }));
  const same = known.filter((item) => item.words === wanted);
  const matches = same.length > 0 ? same : known.filter((item) => item.words.endsWith(` ${wanted}`));
  const departments = new Set(matches.map((item) => item.categoryId));
  return departments.size === 1 ? [...departments][0] : null;
}

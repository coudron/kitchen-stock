import { and, asc, eq, gt, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { connection } from "next/server";
import { db } from "./index";
import {
  catalogProducts,
  categories,
  itemAltStores,
  items,
  itemStoreLinks,
  oneOffItems,
  sections,
  storeCategories,
  stores,
} from "./schema";

/**
 * An item counts as "counted" for the current inventory round if someone
 * confirmed its quantity in the last 12 hours.
 */
const countedRecently = sql<boolean>`coalesce(${items.checkedAt} > now() - interval '12 hours', false)`;
const needsRestock = sql<boolean>`coalesce(${items.onHand} < ${items.parQty}, false)`;
/**
 * An item set to keep 0 stays on the stock list but is not stocked right now
 * (out of season, say), so inventory leaves it out. Shopping needs no check:
 * nothing can be below 0.
 */
const keptInStock = gt(items.parQty, 0);

function toId(value: string | number) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/* ------------------------------- Home ---------------------------------- */

export async function getHomeSummary() {
  await connection();
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      stocked: sql<number>`count(*) filter (where ${keptInStock})::int`,
      /** One-off items are always things to buy. */
      need: sql<number>`(count(*) filter (where ${items.onHand} < ${items.parQty}) + (select count(*) from ${oneOffItems}))::int`,
      uncounted: sql<number>`count(*) filter (where ${items.onHand} is null and ${keptInStock})`.mapWith(Number),
    })
    .from(items);
  return row;
}

/* ----------------------------- Inventory ------------------------------- */

export async function getSectionsWithProgress() {
  await connection();
  return db
    .select({
      id: sections.id,
      name: sections.name,
      photoUrl: sections.photoUrl,
      /** Items to count here; those set to keep 0 are in `notStockedCount` instead. */
      itemCount: sql<number>`count(${items.id}) filter (where ${keptInStock})::int`,
      countedCount: sql<number>`count(${items.id}) filter (where ${countedRecently} and ${keptInStock})::int`,
      needCount: sql<number>`count(${items.id}) filter (where ${needsRestock})::int`,
      notStockedCount: sql<number>`count(${items.id}) filter (where ${items.parQty} = 0)::int`,
    })
    .from(sections)
    .leftJoin(items, eq(items.sectionId, sections.id))
    .groupBy(sections.id)
    .orderBy(asc(sections.sortOrder), asc(sections.name));
}

/**
 * How far along the current inventory round is. Goes by the same counts as the
 * inventory page, so a warning based on this always agrees with that page.
 */
export async function getInventoryStatus() {
  const [sectionRows, [age]] = await Promise.all([
    getSectionsWithProgress(),
    db
      .select({
        hours: sql<number | null>`floor(extract(epoch from now() - max(${items.checkedAt})) / 3600)::int`,
      })
      .from(items)
      .where(keptInStock),
  ]);
  return {
    total: sectionRows.reduce((sum, section) => sum + section.itemCount, 0),
    counted: sectionRows.reduce((sum, section) => sum + section.countedCount, 0),
    /** Sections with something still to count, in the order they are walked. */
    unfinished: sectionRows.filter((section) => section.countedCount < section.itemCount).map((section) => section.name),
    /** Whole hours since any count was last saved. Null when nothing was ever counted. */
    hoursSinceCount: age.hours,
  };
}

export type InventoryItem = Awaited<ReturnType<typeof getInventorySection>> extends infer R
  ? R extends { items: (infer I)[] }
    ? I
    : never
  : never;

export async function getInventorySection(sectionIdParam: string) {
  await connection();
  const sectionId = toId(sectionIdParam);
  if (!sectionId) return null;

  const allSections = await db
    .select({ id: sections.id, name: sections.name, photoUrl: sections.photoUrl })
    .from(sections)
    .orderBy(asc(sections.sortOrder), asc(sections.name));
  const index = allSections.findIndex((s) => s.id === sectionId);
  if (index === -1) return null;

  const rows = await db
    .select({
      id: items.id,
      name: items.name,
      brand: items.brand,
      size: items.size,
      notes: items.notes,
      photoUrl: items.photoUrl,
      parQty: items.parQty,
      onHand: items.onHand,
      checkedAt: items.checkedAt,
      counted: countedRecently,
      storeName: stores.name,
    })
    .from(items)
    .leftJoin(stores, eq(stores.id, items.storeId))
    .where(and(eq(items.sectionId, sectionId), keptInStock))
    .orderBy(asc(items.sortOrder), asc(items.name));
  const [{ notStocked }] = await db
    .select({ notStocked: sql<number>`count(*)::int` })
    .from(items)
    .where(and(eq(items.sectionId, sectionId), eq(items.parQty, 0)));

  return {
    section: allSections[index],
    nextSection: allSections[index + 1] ?? null,
    /** Items that belong here but are set to keep 0, so they are not in `items`. */
    notStocked,
    items: rows.map((r) => ({ ...r, checkedAt: r.checkedAt?.toISOString() ?? null })),
  };
}

/* ------------------------------ Shopping ------------------------------- */

export async function getStoresWithNeeds() {
  await connection();
  const storeRows = await db
    .select({ id: stores.id, name: stores.name })
    .from(stores)
    .orderBy(asc(stores.sortOrder), asc(stores.name));

  const usual = await db
    .select({
      storeId: items.storeId,
      need: sql<number>`count(*)::int`,
      carted: sql<number>`count(*) filter (where ${items.cartedAt} is not null)::int`,
    })
    .from(items)
    .where(and(lt(items.onHand, items.parQty), isNotNull(items.storeId)))
    .groupBy(items.storeId);

  const alternates = await db
    .select({ storeId: itemAltStores.storeId, need: sql<number>`count(*)::int` })
    .from(itemAltStores)
    .innerJoin(items, eq(items.id, itemAltStores.itemId))
    .where(lt(items.onHand, items.parQty))
    .groupBy(itemAltStores.storeId);

  const [{ unassigned }] = await db
    .select({ unassigned: sql<number>`count(*)::int` })
    .from(items)
    .where(and(lt(items.onHand, items.parQty), isNull(items.storeId)));

  const oneOffs = await db
    .select({ storeId: oneOffItems.storeId, cartedStoreId: oneOffItems.cartedStoreId })
    .from(oneOffItems);

  return {
    /** Needed, and not tied to a store, so on every store's list. */
    unassigned: unassigned + oneOffs.filter((item) => item.storeId === null).length,
    stores: storeRows.map((s) => {
      const u = usual.find((r) => r.storeId === s.id);
      return {
        ...s,
        needCount: (u?.need ?? 0) + oneOffs.filter((item) => item.storeId === s.id).length,
        cartedCount: (u?.carted ?? 0) + oneOffs.filter((item) => item.cartedStoreId === s.id).length,
        alternateCount: alternates.find((r) => r.storeId === s.id)?.need ?? 0,
      };
    }),
  };
}

/** The stores and departments to choose between on the one-off item forms. */
function getStoreAndCategoryOptions() {
  return Promise.all([
    db.select({ id: stores.id, name: stores.name }).from(stores).orderBy(asc(stores.sortOrder), asc(stores.name)),
    db
      .select({ id: categories.id, name: categories.name })
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.name)),
  ]);
}

export type OneOffItem = Awaited<ReturnType<typeof getOneOffItems>>["items"][number];

/** Everything waiting to be bought once, whichever store it is for, in the order it was added. */
export async function getOneOffItems() {
  await connection();
  const cartedStore = alias(stores, "carted_store");
  const [[storeRows, categoryRows], rows] = await Promise.all([
    getStoreAndCategoryOptions(),
    db
      .select({
        id: oneOffItems.id,
        name: oneOffItems.name,
        storeId: oneOffItems.storeId,
        storeName: stores.name,
        categoryId: oneOffItems.categoryId,
        categoryName: categories.name,
        cartedStoreName: cartedStore.name,
      })
      .from(oneOffItems)
      .leftJoin(stores, eq(stores.id, oneOffItems.storeId))
      .leftJoin(categories, eq(categories.id, oneOffItems.categoryId))
      .leftJoin(cartedStore, eq(cartedStore.id, oneOffItems.cartedStoreId))
      .orderBy(asc(oneOffItems.id)),
  ]);
  return { items: rows, stores: storeRows, categories: categoryRows };
}

export type ShoppingItem = NonNullable<Awaited<ReturnType<typeof getShoppingList>>>["items"][number];

export async function getShoppingList(storeIdParam: string) {
  await connection();
  const storeId = toId(storeIdParam);
  if (!storeId) return null;

  const [store] = await db.select().from(stores).where(eq(stores.id, storeId));
  if (!store) return null;

  const usualStore = alias(stores, "usual_store");
  const cartedStore = alias(stores, "carted_store");
  const isAltHere = sql<boolean>`exists (
    select 1 from ${itemAltStores}
    where ${itemAltStores.itemId} = ${items.id} and ${itemAltStores.storeId} = ${storeId}
  )`;
  // Departments this store has not ordered yet fall back to the default order, after the rest.
  const aisleOrder = sql<number>`coalesce(${storeCategories.sortOrder}, 1000 + ${categories.sortOrder}, 100000)`;

  const rows = await db
    .select({
      id: items.id,
      name: items.name,
      brand: items.brand,
      size: items.size,
      notes: items.notes,
      photoUrl: items.photoUrl,
      needQty: sql<number>`${items.parQty} - ${items.onHand}`.mapWith(Number),
      categoryId: items.categoryId,
      categoryName: categories.name,
      aisleOrder: aisleOrder.mapWith(Number),
      usualStoreId: items.storeId,
      usualStoreName: usualStore.name,
      carted: sql<boolean>`${items.cartedAt} is not null`,
      cartedStoreId: items.cartedStoreId,
      cartedStoreName: cartedStore.name,
      /** The product's page on this store's website, when the lookup found one. */
      productUrl: itemStoreLinks.url,
    })
    .from(items)
    .leftJoin(categories, eq(categories.id, items.categoryId))
    .leftJoin(itemStoreLinks, and(eq(itemStoreLinks.itemId, items.id), eq(itemStoreLinks.storeId, storeId)))
    .leftJoin(
      storeCategories,
      and(eq(storeCategories.categoryId, items.categoryId), eq(storeCategories.storeId, storeId)),
    )
    .leftJoin(usualStore, eq(usualStore.id, items.storeId))
    .leftJoin(cartedStore, eq(cartedStore.id, items.cartedStoreId))
    .where(
      and(
        lt(items.onHand, items.parQty),
        // Usual store is here, no usual store at all, or this store is a listed alternate.
        or(eq(items.storeId, storeId), isNull(items.storeId), isAltHere),
      ),
    )
    .orderBy(aisleOrder, asc(categories.name), asc(items.name));

  const oneOffRows = await db
    .select({
      id: oneOffItems.id,
      name: oneOffItems.name,
      categoryId: oneOffItems.categoryId,
      categoryName: categories.name,
      aisleOrder: aisleOrder.mapWith(Number),
      usualStoreId: oneOffItems.storeId,
      carted: sql<boolean>`${oneOffItems.cartedAt} is not null`,
      cartedStoreId: oneOffItems.cartedStoreId,
      cartedStoreName: cartedStore.name,
    })
    .from(oneOffItems)
    .leftJoin(categories, eq(categories.id, oneOffItems.categoryId))
    .leftJoin(
      storeCategories,
      and(eq(storeCategories.categoryId, oneOffItems.categoryId), eq(storeCategories.storeId, storeId)),
    )
    .leftJoin(cartedStore, eq(cartedStore.id, oneOffItems.cartedStoreId))
    .where(or(eq(oneOffItems.storeId, storeId), isNull(oneOffItems.storeId)))
    .orderBy(asc(oneOffItems.id));

  const [storeOptions, categoryOptions] = await getStoreAndCategoryOptions();

  const stockItems = rows.map((r) => ({
    ...r,
    kind: "stock" as "stock" | "oneOff",
    needQty: r.needQty as number | null,
    /** True when this store is only an alternate for the item. */
    alternate: r.usualStoreId !== null && r.usualStoreId !== storeId,
  }));
  const oneOffs: typeof stockItems = oneOffRows.map((r) => ({
    ...r,
    kind: "oneOff",
    brand: "",
    size: "",
    notes: "",
    photoUrl: null,
    /** The amount, if any, is part of what was typed. */
    needQty: null,
    usualStoreName: null,
    productUrl: null,
    alternate: false,
  }));

  return {
    store: { id: store.id, name: store.name },
    stores: storeOptions,
    categories: categoryOptions,
    // One walk through the store: each department holds its stock items, then its one-off items.
    // Both lists are already in order and sorting keeps that order within a department.
    items: [...stockItems, ...oneOffs].sort(
      (a, b) =>
        a.aisleOrder - b.aisleOrder ||
        (a.categoryName ?? "").localeCompare(b.categoryName ?? "") ||
        (a.categoryId ?? 0) - (b.categoryId ?? 0),
    ),
  };
}

/* ------------------------------- Manage -------------------------------- */

export async function getSections() {
  await connection();
  return db
    .select({
      id: sections.id,
      name: sections.name,
      photoUrl: sections.photoUrl,
      itemCount: sql<number>`count(${items.id})::int`,
    })
    .from(sections)
    .leftJoin(items, eq(items.sectionId, sections.id))
    .groupBy(sections.id)
    .orderBy(asc(sections.sortOrder), asc(sections.name));
}

export async function getStores() {
  await connection();
  return db
    .select({
      id: stores.id,
      name: stores.name,
      itemCount: sql<number>`count(${items.id})::int`,
    })
    .from(stores)
    .leftJoin(items, eq(items.storeId, stores.id))
    .groupBy(stores.id)
    .orderBy(asc(stores.sortOrder), asc(stores.name));
}

export async function getCategories() {
  await connection();
  return db
    .select({
      id: categories.id,
      name: categories.name,
      itemCount: sql<number>`count(${items.id})::int`,
    })
    .from(categories)
    .leftJoin(items, eq(items.categoryId, categories.id))
    .groupBy(categories.id)
    .orderBy(asc(categories.sortOrder), asc(categories.name));
}

/** Departments in the order you walk them at one store. */
export async function getStoreAisles(storeIdParam: string) {
  await connection();
  const storeId = toId(storeIdParam);
  if (!storeId) return null;
  const [store] = await db.select().from(stores).where(eq(stores.id, storeId));
  if (!store) return null;

  const order = sql<number>`coalesce(${storeCategories.sortOrder}, 1000 + ${categories.sortOrder})`;
  const aisles = await db
    .select({ id: categories.id, name: categories.name })
    .from(categories)
    .leftJoin(
      storeCategories,
      and(eq(storeCategories.categoryId, categories.id), eq(storeCategories.storeId, storeId)),
    )
    .orderBy(order, asc(categories.name));

  return { store: { id: store.id, name: store.name }, aisles };
}

export type StockListItem = Awaited<ReturnType<typeof getStockList>>["items"][number];

/**
 * The whole stock list, with everything the item form needs for each item, so
 * an item can be edited in a dialog on top of the list without another request.
 */
export async function getStockList() {
  await connection();
  const [sectionRows, storeRows, categoryRows, itemRows, altRows, linkRows] = await Promise.all([
    db.select({ id: sections.id, name: sections.name }).from(sections).orderBy(asc(sections.sortOrder), asc(sections.name)),
    db.select({ id: stores.id, name: stores.name }).from(stores).orderBy(asc(stores.sortOrder), asc(stores.name)),
    db.select({ id: categories.id, name: categories.name }).from(categories).orderBy(asc(categories.sortOrder), asc(categories.name)),
    db
      .select({
        id: items.id,
        name: items.name,
        brand: items.brand,
        size: items.size,
        notes: items.notes,
        photoUrl: items.photoUrl,
        parQty: items.parQty,
        sectionId: items.sectionId,
        categoryId: items.categoryId,
        storeId: items.storeId,
      })
      .from(items)
      .orderBy(asc(items.sortOrder), asc(items.name)),
    db.select({ itemId: itemAltStores.itemId, storeId: itemAltStores.storeId }).from(itemAltStores),
    db
      .select({ itemId: itemStoreLinks.itemId, storeId: itemStoreLinks.storeId, url: itemStoreLinks.url })
      .from(itemStoreLinks),
  ]);

  const storeNames = new Map(storeRows.map((store) => [store.id, store.name]));
  const categoryNames = new Map(categoryRows.map((category) => [category.id, category.name]));
  const alts = new Map<number, number[]>();
  for (const row of altRows) alts.set(row.itemId, [...(alts.get(row.itemId) ?? []), row.storeId]);
  const links = new Map<number, { storeId: number; url: string }[]>();
  for (const row of linkRows) {
    links.set(row.itemId, [...(links.get(row.itemId) ?? []), { storeId: row.storeId, url: row.url }]);
  }

  return {
    sections: sectionRows,
    stores: storeRows,
    categories: categoryRows,
    items: itemRows.map((item) => ({
      ...item,
      storeName: item.storeId === null ? null : (storeNames.get(item.storeId) ?? null),
      categoryName: item.categoryId === null ? null : (categoryNames.get(item.categoryId) ?? null),
      altStoreIds: alts.get(item.id) ?? [],
      storeLinks: links.get(item.id) ?? [],
    })),
  };
}

/** Everything the item form needs: the pick lists, plus the item when editing. */
export async function getItemFormData(itemIdParam?: string) {
  await connection();
  const [sectionRows, storeRows, categoryRows] = await Promise.all([
    db.select({ id: sections.id, name: sections.name }).from(sections).orderBy(asc(sections.sortOrder), asc(sections.name)),
    db.select({ id: stores.id, name: stores.name }).from(stores).orderBy(asc(stores.sortOrder), asc(stores.name)),
    db.select({ id: categories.id, name: categories.name }).from(categories).orderBy(asc(categories.sortOrder), asc(categories.name)),
  ]);
  const lists = { sections: sectionRows, stores: storeRows, categories: categoryRows };

  if (itemIdParam === undefined) return { ...lists, item: null };

  const itemId = toId(itemIdParam);
  if (!itemId) return null;
  const [item] = await db.select().from(items).where(eq(items.id, itemId));
  if (!item) return null;
  const alts = await db
    .select({ storeId: itemAltStores.storeId })
    .from(itemAltStores)
    .where(eq(itemAltStores.itemId, itemId));
  const storeLinks = await db
    .select({ storeId: itemStoreLinks.storeId, url: itemStoreLinks.url })
    .from(itemStoreLinks)
    .where(eq(itemStoreLinks.itemId, itemId));

  return {
    ...lists,
    item: {
      id: item.id,
      name: item.name,
      brand: item.brand,
      size: item.size,
      notes: item.notes,
      photoUrl: item.photoUrl,
      sectionId: item.sectionId,
      categoryId: item.categoryId,
      storeId: item.storeId,
      parQty: item.parQty,
      altStoreIds: alts.map((a) => a.storeId),
      storeLinks,
    },
  };
}

/* ---------------------------- Product catalog --------------------------- */

/** The text a catalog search looks through. The same expression as the search index in schema.ts. */
const catalogDocument = sql`to_tsvector('simple', ${catalogProducts.title} || ' ' || ${catalogProducts.brand})`;

/**
 * Products from the given store websites that contain every word typed. The
 * last word may be unfinished ("kikk soy" finds Kikkoman Soy Sauce). Shorter
 * titles come first: they are usually the plain product, not a variety of it.
 *
 * A store often lists one product several times, once per package size, under
 * the same title. Those come back as one match with `count` above 1 and no
 * `url`, because nothing here says which page is which size.
 */
export async function searchCatalog(text: string, siteKeys: string[], limit = 8) {
  await connection();
  // The store lists drop apostrophes ("Boars Head"), so do the same before splitting into words.
  const words = text.toLowerCase().replace(/['’]/g, "").match(/[a-z0-9]+/g)?.slice(0, 8) ?? [];
  if (words.length === 0 || siteKeys.length === 0) return [];
  const query = words.map((word) => `${word}:*`).join(" & ");

  const rows = await db
    .select({
      site: catalogProducts.site,
      title: catalogProducts.title,
      brand: catalogProducts.brand,
      size: catalogProducts.size,
      count: sql<number>`count(*)::int`,
      url: sql<string>`min(${catalogProducts.url})`,
    })
    .from(catalogProducts)
    .where(and(inArray(catalogProducts.site, siteKeys), sql`${catalogDocument} @@ to_tsquery('simple', ${query})`))
    .groupBy(catalogProducts.site, catalogProducts.title, catalogProducts.brand, catalogProducts.size)
    .orderBy(sql`char_length(${catalogProducts.title})`, asc(catalogProducts.title), asc(catalogProducts.site))
    .limit(limit);
  return rows.map((row) => ({ ...row, url: row.count === 1 ? row.url : null }));
}

export type CatalogMatch = Awaited<ReturnType<typeof searchCatalog>>[number];

"use server";

import { and, eq, gt, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import {
  categories,
  itemAltStores,
  items,
  itemStoreLinks,
  oneOffItems,
  sections,
  storeCategories,
  stores,
} from "@/db/schema";
import { guessDepartment, ONE_OFF_MAX_LENGTH, splitLines } from "@/lib/one-off";
import { deletePhoto, isOwnPhotoUrl } from "@/lib/photos";
import { isSafeLink } from "@/lib/store-sites";

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? { data?: undefined } : { data: T }))
  | { ok: false; error: string };

const id = z.number().int().positive();
const name = z.string().trim().min(1, "Enter a name.").max(80, "That name is too long.");
/** Only photo URLs that our own upload endpoint could have produced. */
const ownPhoto = z
  .string()
  .nullable()
  .refine((url) => url === null || isOwnPhotoUrl(url), "That photo could not be used.");

function fail(error: unknown, fallback = "Something went wrong. Please try again."): { ok: false; error: string } {
  if (error instanceof z.ZodError) {
    return { ok: false, error: error.issues[0]?.message ?? fallback };
  }
  console.error(error);
  return { ok: false, error: fallback };
}

/* ----------------------------- Inventory ------------------------------- */

export async function setOnHand(itemId: number, quantity: number): Promise<ActionResult> {
  try {
    const qty = z.number().int().min(0).max(999).parse(quantity);
    await db
      .update(items)
      .set({ onHand: qty, checkedAt: new Date() })
      .where(eq(items.id, id.parse(itemId)));
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

/** Marks everything in a section that has not been counted this round as fully stocked. */
export async function markRestFullyStocked(sectionId: number): Promise<ActionResult> {
  try {
    await db
      .update(items)
      .set({ onHand: sql`greatest(${items.parQty}, coalesce(${items.onHand}, 0))`, checkedAt: new Date() })
      .where(
        and(
          eq(items.sectionId, id.parse(sectionId)),
          // Items set to keep 0 are not on the count screen, so they are left alone.
          gt(items.parQty, 0),
          or(isNull(items.checkedAt), lt(items.checkedAt, sql`now() - interval '12 hours'`)),
        ),
      );
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

/* ------------------------------ Shopping ------------------------------- */

export async function setCarted(itemId: number, storeId: number, carted: boolean): Promise<ActionResult> {
  try {
    await db
      .update(items)
      .set(
        carted
          ? { cartedAt: new Date(), cartedStoreId: id.parse(storeId) }
          : { cartedAt: null, cartedStoreId: null },
      )
      .where(eq(items.id, id.parse(itemId)));
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

/**
 * Everything checked off at this store is bought: stock items go back to fully
 * stocked, and one-off items have done their job and are deleted.
 */
export async function finishTrip(storeId: number): Promise<ActionResult<{ restocked: number; oneOffs: number }>> {
  try {
    const parsedStore = id.parse(storeId);
    const data = await db.transaction(async (tx) => {
      const restocked = await tx
        .update(items)
        .set({
          onHand: sql`greatest(${items.parQty}, coalesce(${items.onHand}, 0))`,
          checkedAt: new Date(),
          cartedAt: null,
          cartedStoreId: null,
        })
        .where(and(eq(items.cartedStoreId, parsedStore), isNotNull(items.cartedAt)))
        .returning({ id: items.id });
      const oneOffs = await tx
        .delete(oneOffItems)
        .where(and(eq(oneOffItems.cartedStoreId, parsedStore), isNotNull(oneOffItems.cartedAt)))
        .returning({ id: oneOffItems.id });
      return { restocked: restocked.length, oneOffs: oneOffs.length };
    });
    refresh();
    return { ok: true, data };
  } catch (error) {
    return fail(error);
  }
}

/* --------------------------- One-off items ----------------------------- */

const oneOffName = z
  .string()
  .trim()
  .min(1, "Type what you need.")
  .max(ONE_OFF_MAX_LENGTH, `Keep each item under ${ONE_OFF_MAX_LENGTH} characters.`);

/** Adds one item per line of text, such as the ingredients of a recipe. */
export async function addOneOffItems(text: string, storeId: number | null): Promise<ActionResult<{ added: number }>> {
  try {
    const names = z
      .array(oneOffName)
      .min(1, "Type what you need.")
      .max(100, "That is more than 100 items. Add them in smaller batches.")
      .parse(splitLines(z.string().max(20_000, "That is too much text.").parse(text)));
    const store = id.nullable().parse(storeId);
    const stock = await db.select({ name: items.name, categoryId: items.categoryId }).from(items);
    await db
      .insert(oneOffItems)
      .values(names.map((line) => ({ name: line, storeId: store, categoryId: guessDepartment(line, stock) })));
    refresh();
    return { ok: true, data: { added: names.length } };
  } catch (error) {
    return fail(error, "Could not add that. Please try again.");
  }
}

const oneOffInput = z.object({ id, name: oneOffName, storeId: id.nullable(), categoryId: id.nullable() });

export async function saveOneOffItem(input: z.input<typeof oneOffInput>): Promise<ActionResult> {
  try {
    const { id: itemId, ...values } = oneOffInput.parse(input);
    const rows = await db
      .update(oneOffItems)
      .set(values)
      .where(eq(oneOffItems.id, itemId))
      .returning({ id: oneOffItems.id });
    refresh();
    if (rows.length === 0) return { ok: false, error: "That item is no longer on the list." };
    return { ok: true };
  } catch (error) {
    return fail(error, "Could not save that. Please try again.");
  }
}

export async function deleteOneOffItem(itemId: number): Promise<ActionResult> {
  try {
    await db.delete(oneOffItems).where(eq(oneOffItems.id, id.parse(itemId)));
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error, "Could not remove that. Please try again.");
  }
}

export async function setOneOffCarted(itemId: number, storeId: number, carted: boolean): Promise<ActionResult> {
  try {
    await db
      .update(oneOffItems)
      .set(
        carted
          ? { cartedAt: new Date(), cartedStoreId: id.parse(storeId) }
          : { cartedAt: null, cartedStoreId: null },
      )
      .where(eq(oneOffItems.id, id.parse(itemId)));
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

/* -------------------------------- Items -------------------------------- */

const itemInput = z.object({
  id: id.optional(),
  name,
  brand: z.string().trim().max(80).default(""),
  size: z.string().trim().max(80).default(""),
  notes: z.string().trim().max(500).default(""),
  photoUrl: ownPhoto,
  sectionId: id,
  categoryId: id.nullable(),
  storeId: id.nullable(),
  altStoreIds: z.array(id).max(50).default([]),
  /** The product's page on a store's website. */
  storeLinks: z
    .array(z.object({ storeId: id, url: z.string().trim().refine(isSafeLink, "That store link could not be used.") }))
    .max(50)
    .default([]),
  /** 0 means "not stocked right now": on the stock list, left out of inventory and shopping. */
  parQty: z.number().int().min(0).max(99),
});

export type ItemInput = z.input<typeof itemInput>;

export async function saveItem(input: ItemInput): Promise<ActionResult<{ id: number }>> {
  try {
    const data = itemInput.parse(input);
    const { id: itemId, altStoreIds, storeLinks, ...values } = data;
    // An item's usual store is never also one of its alternates.
    const alternates = [...new Set(altStoreIds)].filter((storeId) => storeId !== values.storeId);
    // One link per store; the last one given wins.
    const links = [...new Map(storeLinks.map((link) => [link.storeId, link.url])).entries()];

    let previousPhoto: string | null = null;
    const savedId = await db.transaction(async (tx) => {
      let rowId: number;
      if (itemId) {
        const [existing] = await tx.select({ photoUrl: items.photoUrl }).from(items).where(eq(items.id, itemId));
        if (!existing) throw new z.ZodError([{ code: "custom", message: "That item no longer exists.", path: [], input }]);
        previousPhoto = existing.photoUrl;
        // An item that is no longer stocked cannot stay in someone's cart.
        const notStocked = values.parQty === 0 ? { cartedAt: null, cartedStoreId: null } : {};
        await tx.update(items).set({ ...values, ...notStocked }).where(eq(items.id, itemId));
        await tx.delete(itemAltStores).where(eq(itemAltStores.itemId, itemId));
        await tx.delete(itemStoreLinks).where(eq(itemStoreLinks.itemId, itemId));
        rowId = itemId;
      } else {
        const [row] = await tx.insert(items).values(values).returning({ id: items.id });
        rowId = row.id;
      }
      if (alternates.length > 0) {
        await tx.insert(itemAltStores).values(alternates.map((storeId) => ({ itemId: rowId, storeId })));
      }
      if (links.length > 0) {
        await tx.insert(itemStoreLinks).values(links.map(([storeId, url]) => ({ itemId: rowId, storeId, url })));
      }
      return rowId;
    });

    if (previousPhoto && previousPhoto !== values.photoUrl) await deletePhoto(previousPhoto);
    refresh();
    return { ok: true, data: { id: savedId } };
  } catch (error) {
    return fail(error, "Could not save the item. Please try again.");
  }
}

/**
 * Deletes an item. From the item's own page this redirects to the stock list,
 * because re-rendering the page of a deleted item would show a 404. The edit
 * dialog on the stock list passes `stay` and closes itself instead.
 */
export async function deleteItem(itemId: number, options?: { stay?: boolean }): Promise<ActionResult | void> {
  try {
    const [row] = await db
      .delete(items)
      .where(eq(items.id, id.parse(itemId)))
      .returning({ photoUrl: items.photoUrl });
    await deletePhoto(row?.photoUrl);
  } catch (error) {
    return fail(error, "Could not delete the item.");
  }
  refresh();
  if (options?.stay === true) return { ok: true };
  redirect("/manage");
}

/* -------------------- Sections, stores, departments -------------------- */

async function nextSortOrder(table: typeof sections | typeof stores | typeof categories) {
  const [row] = await db.select({ next: sql<number>`coalesce(max(${table.sortOrder}), -1) + 1` }).from(table);
  return Number(row.next);
}

async function reorder(table: typeof sections | typeof stores | typeof categories, orderedIds: number[]) {
  const ids = z.array(id).max(500).parse(orderedIds);
  await db.transaction(async (tx) => {
    for (const [index, rowId] of ids.entries()) {
      await tx.update(table).set({ sortOrder: index }).where(eq(table.id, rowId));
    }
  });
}

export async function createSection(value: string): Promise<ActionResult> {
  try {
    await db.insert(sections).values({ name: name.parse(value), sortOrder: await nextSortOrder(sections) });
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function renameSection(sectionId: number, value: string): Promise<ActionResult> {
  try {
    await db.update(sections).set({ name: name.parse(value) }).where(eq(sections.id, id.parse(sectionId)));
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

/** Sets or clears the photo of the place a section is: the fridge, the pantry shelves... */
export async function setSectionPhoto(sectionId: number, photoUrl: string | null): Promise<ActionResult> {
  try {
    const parsed = id.parse(sectionId);
    const url = ownPhoto.parse(photoUrl);
    const [existing] = await db.select({ photoUrl: sections.photoUrl }).from(sections).where(eq(sections.id, parsed));
    if (!existing) return { ok: false, error: "That section no longer exists." };
    await db.update(sections).set({ photoUrl: url }).where(eq(sections.id, parsed));
    if (existing.photoUrl && existing.photoUrl !== url) await deletePhoto(existing.photoUrl);
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteSection(sectionId: number): Promise<ActionResult> {
  try {
    const parsed = id.parse(sectionId);
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(items)
      .where(eq(items.sectionId, parsed));
    if (count > 0) {
      return {
        ok: false,
        error: `This section still has ${count} item${count === 1 ? "" : "s"}. Move or delete them first.`,
      };
    }
    const [row] = await db.delete(sections).where(eq(sections.id, parsed)).returning({ photoUrl: sections.photoUrl });
    await deletePhoto(row?.photoUrl);
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function reorderSections(orderedIds: number[]): Promise<ActionResult> {
  try {
    await reorder(sections, orderedIds);
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function createStore(value: string): Promise<ActionResult> {
  try {
    await db.insert(stores).values({ name: name.parse(value), sortOrder: await nextSortOrder(stores) });
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function renameStore(storeId: number, value: string): Promise<ActionResult> {
  try {
    await db.update(stores).set({ name: name.parse(value) }).where(eq(stores.id, id.parse(storeId)));
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

/** Items that used this store keep existing; they just lose their usual store. */
export async function deleteStore(storeId: number): Promise<ActionResult> {
  try {
    await db.delete(stores).where(eq(stores.id, id.parse(storeId)));
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function reorderStores(orderedIds: number[]): Promise<ActionResult> {
  try {
    await reorder(stores, orderedIds);
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function createCategory(value: string): Promise<ActionResult> {
  try {
    await db.insert(categories).values({ name: name.parse(value), sortOrder: await nextSortOrder(categories) });
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function renameCategory(categoryId: number, value: string): Promise<ActionResult> {
  try {
    await db.update(categories).set({ name: name.parse(value) }).where(eq(categories.id, id.parse(categoryId)));
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

/** Items in this department keep existing; they show under "Other" when shopping. */
export async function deleteCategory(categoryId: number): Promise<ActionResult> {
  try {
    await db.delete(categories).where(eq(categories.id, id.parse(categoryId)));
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

export async function reorderCategories(orderedIds: number[]): Promise<ActionResult> {
  try {
    await reorder(categories, orderedIds);
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

/** Saves the order you walk through departments at one store. */
export async function reorderStoreAisles(storeId: number, orderedCategoryIds: number[]): Promise<ActionResult> {
  try {
    const parsedStore = id.parse(storeId);
    const ids = z.array(id).max(500).parse(orderedCategoryIds);
    const known = ids.length
      ? await db.select({ id: categories.id }).from(categories).where(inArray(categories.id, ids))
      : [];
    const valid = ids.filter((categoryId) => known.some((c) => c.id === categoryId));

    await db.transaction(async (tx) => {
      await tx.delete(storeCategories).where(eq(storeCategories.storeId, parsedStore));
      if (valid.length > 0) {
        await tx
          .insert(storeCategories)
          .values(valid.map((categoryId, index) => ({ storeId: parsedStore, categoryId, sortOrder: index })));
      }
    });
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

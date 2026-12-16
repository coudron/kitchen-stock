import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/** A storage area in the kitchen: Fridge, Back Fridge, Pantry... */
export const sections = pgTable("sections", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  /** A photo of the place itself, so whoever is counting can find it. */
  photoUrl: text("photo_url"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** A grocery store we shop at: Publix, Whole Foods... */
export const stores = pgTable("stores", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** A grocery department / aisle group: Produce, Dairy, Meat... */
export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  /** Default walking order, used by stores that have no custom order. */
  sortOrder: integer("sort_order").notNull().default(0),
});

/** The order you walk through departments at one particular store. */
export const storeCategories = pgTable(
  "store_categories",
  {
    storeId: integer("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").notNull(),
  },
  (t) => [primaryKey({ columns: [t.storeId, t.categoryId] })],
);

/** One line on the standard stock list. */
export const items = pgTable(
  "items",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    brand: text("brand").notNull().default(""),
    size: text("size").notNull().default(""),
    notes: text("notes").notNull().default(""),
    photoUrl: text("photo_url"),
    sectionId: integer("section_id")
      .notNull()
      .references(() => sections.id, { onDelete: "restrict" }),
    categoryId: integer("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    /** The store we usually buy this at. */
    storeId: integer("store_id").references(() => stores.id, {
      onDelete: "set null",
    }),
    /** How many we want to keep in the house. */
    parQty: integer("par_qty").notNull().default(1),
    /** How many were there at the last count. Null = never counted. */
    onHand: integer("on_hand"),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    /** Set while the item is sitting in a shopping cart. */
    cartedAt: timestamp("carted_at", { withTimezone: true }),
    cartedStoreId: integer("carted_store_id").references(() => stores.id, {
      onDelete: "set null",
    }),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("items_section_idx").on(t.sectionId), index("items_store_idx").on(t.storeId)],
);

/** Other stores that also carry an item. */
export const itemAltStores = pgTable(
  "item_alt_stores",
  {
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    storeId: integer("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.storeId] })],
);

/** The product's page on a store's website, found by the AI lookup. */
export const itemStoreLinks = pgTable(
  "item_store_links",
  {
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    storeId: integer("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.storeId] })],
);

/**
 * Something to buy once, such as an ingredient for a recipe. It is not on the
 * stock list and has no count: it goes on the shopping list when it is added
 * and is deleted once the trip it was bought on is finished.
 */
export const oneOffItems = pgTable("one_off_items", {
  id: serial("id").primaryKey(),
  /** As it was typed, amount included: "2 cans coconut milk". */
  name: text("name").notNull(),
  categoryId: integer("category_id").references(() => categories.id, { onDelete: "set null" }),
  /** Where to buy it. Null = any store, so it shows on every store's list. */
  storeId: integer("store_id").references(() => stores.id, { onDelete: "set null" }),
  /** Set while it is sitting in a shopping cart. */
  cartedAt: timestamp("carted_at", { withTimezone: true }),
  cartedStoreId: integer("carted_store_id").references(() => stores.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * A product a store sells, loaded in bulk from the store's own public product
 * list by `npm run catalog:import`. It is reference data for the item form's
 * product picker: nothing on the stock list points at these rows, so a store's
 * products can be reloaded or removed at any time.
 */
export const catalogProducts = pgTable(
  "catalog_products",
  {
    id: serial("id").primaryKey(),
    /** The store website it came from: a `key` in `src/lib/store-sites.ts`. */
    site: text("site").notNull(),
    /** The store's own id for the product. */
    externalId: text("external_id").notNull(),
    /** The product as the store names it, usually with the brand in front. */
    title: text("title").notNull(),
    /** Empty when the store's list does not give it separately. */
    brand: text("brand").notNull().default(""),
    size: text("size").notNull().default(""),
    /** The product's page on the store's website. */
    url: text("url").notNull(),
    /** When an import last found the product in the store's list. */
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("catalog_products_site_external_idx").on(t.site, t.externalId),
    // Must stay the same expression as `catalogDocument` in queries.ts, or searches stop using it.
    index("catalog_products_search_idx").using("gin", sql`to_tsvector('simple', ${t.title} || ' ' || ${t.brand})`),
  ],
);

export type Section = typeof sections.$inferSelect;
export type Store = typeof stores.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Item = typeof items.$inferSelect;

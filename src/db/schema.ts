import {
  index,
  integer,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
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

export type Section = typeof sections.$inferSelect;
export type Store = typeof stores.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Item = typeof items.$inferSelect;

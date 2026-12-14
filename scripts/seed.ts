/**
 * Fills an empty database with starter sections, stores, departments and a few
 * example items. Safe to run more than once: it does nothing if data exists.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config({ path: ".env" });

async function main() {
  const { db } = await import("../src/db");
  const { categories, items, itemAltStores, sections, storeCategories, stores } =
    await import("../src/db/schema");

  const existing = await db.select({ id: sections.id }).from(sections).limit(1);
  if (existing.length > 0) {
    console.log("Database already has data, skipping seed.");
    process.exit(0);
  }

  const sectionRows = await db
    .insert(sections)
    .values(["Fridge", "Back Fridge", "Freezer", "Pantry"].map((name, i) => ({ name, sortOrder: i })))
    .returning();
  const storeRows = await db
    .insert(stores)
    .values(["Publix", "Whole Foods"].map((name, i) => ({ name, sortOrder: i })))
    .returning();
  const categoryRows = await db
    .insert(categories)
    .values(
      [
        "Produce",
        "Bakery",
        "Deli",
        "Meat & Seafood",
        "Dairy & Eggs",
        "Frozen",
        "Beverages",
        "Pantry & Dry Goods",
        "Condiments & Sauces",
        "Snacks",
        "Household",
      ].map((name, i) => ({ name, sortOrder: i })),
    )
    .returning();

  await db.insert(storeCategories).values(
    storeRows.flatMap((store) =>
      categoryRows.map((c) => ({ storeId: store.id, categoryId: c.id, sortOrder: c.sortOrder })),
    ),
  );

  const section = (name: string) => sectionRows.find((s) => s.name === name)!.id;
  const store = (name: string) => storeRows.find((s) => s.name === name)!.id;
  const category = (name: string) => categoryRows.find((c) => c.name === name)!.id;

  const itemRows = await db
    .insert(items)
    .values([
      { name: "Soy Sauce", brand: "Kikkoman", size: "15 oz", sectionId: section("Fridge"), categoryId: category("Condiments & Sauces"), storeId: store("Publix"), parQty: 1 },
      { name: "Mayonnaise", brand: "Hellmann's", size: "30 oz", sectionId: section("Fridge"), categoryId: category("Condiments & Sauces"), storeId: store("Publix"), parQty: 1 },
      { name: "Whole Milk", brand: "Organic Valley", size: "Half gallon", sectionId: section("Fridge"), categoryId: category("Dairy & Eggs"), storeId: store("Whole Foods"), parQty: 2 },
      { name: "Iced Coffee", brand: "Stok", size: "48 oz", sectionId: section("Back Fridge"), categoryId: category("Beverages"), storeId: store("Publix"), parQty: 3 },
      { name: "Non-Fat Milk", brand: "Horizon", size: "Half gallon", sectionId: section("Back Fridge"), categoryId: category("Dairy & Eggs"), storeId: store("Publix"), parQty: 2 },
      { name: "Jasmine Rice", brand: "Lundberg", size: "2 lb bag", sectionId: section("Pantry"), categoryId: category("Pantry & Dry Goods"), storeId: store("Whole Foods"), parQty: 1 },
      { name: "Ketchup", brand: "Heinz", size: "20 oz", sectionId: section("Pantry"), categoryId: category("Condiments & Sauces"), storeId: store("Publix"), parQty: 1 },
    ])
    .returning();

  // A few things both stores carry.
  const both = ["Whole Milk", "Ketchup", "Jasmine Rice"];
  await db.insert(itemAltStores).values(
    itemRows
      .filter((i) => both.includes(i.name))
      .map((i) => ({
        itemId: i.id,
        storeId: i.storeId === store("Publix") ? store("Whole Foods") : store("Publix"),
      })),
  );

  console.log(
    `Seeded ${sectionRows.length} sections, ${storeRows.length} stores, ${categoryRows.length} departments, ${itemRows.length} items.`,
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

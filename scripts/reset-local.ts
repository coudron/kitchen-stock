/**
 * Empties every table in a LOCAL development database so `db:seed` can refill
 * it. Refuses to run against anything that is not localhost, so it can never
 * wipe the real (Neon) kitchen data by accident.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config({ path: ".env" });

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  const host = new URL(url).hostname;
  if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
    throw new Error(`Refusing to reset: DATABASE_URL points at "${host}", not a local database.`);
  }

  const { db } = await import("../src/db");
  const { sql } = await import("drizzle-orm");
  await db.execute(
    sql`truncate table one_off_items, item_store_links, item_alt_stores, items, store_categories, categories, stores, sections restart identity cascade`,
  );
  console.log("Local database emptied.");
  process.exit(0);
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});

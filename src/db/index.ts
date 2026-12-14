import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { kitchenPool?: Pool };

function createPool() {
  if (!process.env.DATABASE_URL) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local and add your Neon connection string.",
    );
  }
  return new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
}

function getPool() {
  // Reuse one pool across hot reloads in dev and across requests in production.
  globalForDb.kitchenPool ??= createPool();
  return globalForDb.kitchenPool;
}

export const db = drizzle({ client: getPool(), schema });
export { schema };

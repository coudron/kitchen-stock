# Kitchen Stock

A mobile-first web app for keeping the kitchen stocked. It has three parts:

- **Take inventory** – pick a kitchen section (Fridge, Back Fridge, Pantry...) and tap how many of each item is there. Every item shows its photo, brand, size and usual store, and offers only the sensible answers (an item you keep 2 of offers None / 1 / 2).
- **Go shopping** – pick a store and get everything that is below its stock level, grouped by department in the order you walk that store. Tap items as they go in the cart, then finish the trip to mark them restocked.
- **Stock list** – the standard list of what the house should have: items with photos, kitchen sections, stores, departments and each store's aisle order.

Built with Next.js (App Router), [shadcn/ui](https://ui.shadcn.com), Postgres on Neon via Drizzle ORM, and Vercel Blob for photos.

## Setup

1. **Database.** Create a project at [neon.tech](https://neon.tech) and copy the *pooled* connection string.
2. **Environment.** Copy `.env.example` to `.env.local` and set `DATABASE_URL`.
3. **Install and create the tables.**

   ```bash
   npm install
   npm run db:setup
   ```

   `db:setup` applies the migrations in `drizzle/` and, if the database is empty, adds starter sections, stores, departments and a few example items. Edit or delete those in the app.
4. **Run it.**

   ```bash
   npm run dev
   ```

### Deploying to Vercel

1. Import the repository into Vercel.
2. Add `DATABASE_URL` (or connect Neon through the Vercel Marketplace, which sets it for you).
3. In the project's **Storage** tab, create a **Blob** store. This adds `BLOB_READ_WRITE_TOKEN`, which the app uses for item photos.
4. Deploy. Run `npm run db:setup` once against the production database if you have not already.

Without a Blob token, local development saves photos to `public/uploads` instead.

> The app currently has no login. Anyone with the URL can view and change the list, so keep the URL private until access control is added.

## How it works

| Concept | Meaning |
| --- | --- |
| Stock level (`par_qty`) | How many of an item the house should have. |
| On hand (`on_hand`) | How many were there at the last count. Empty means never counted. |
| Needs buying | `on_hand < par_qty`. The quantity to buy is the difference. |
| Counted | The count was confirmed in the last 12 hours. Older counts are shown as "last count" and can be confirmed with one tap. |
| Usual store / also fine to buy at | An item appears on its usual store's list. Other stores that carry it can optionally include it with the "Also pick up items from other stores" switch. |
| Aisle order | Each store has its own ordering of departments. Shopping lists follow it. |
| Finishing a trip | Items checked off at that store are set back to their stock level. Unchecked items stay on the list. |

## Project layout

```
src/app            Pages (home, inventory, shop, manage) and server actions
src/app/actions.ts All data changes (server actions)
src/components     Screens' interactive parts and shadcn/ui components (components/ui)
src/db             Drizzle schema, database client and read queries
src/lib            Photo storage, image compression, small helpers
drizzle            SQL migrations
scripts/seed.ts    Starter data
e2e/smoke.cjs      Browser smoke test
CLAUDE.md          Project notes, decisions and roadmap for AI coding sessions
```

## Useful commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run db:generate` | Create a migration after editing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Add starter data to an empty database |
| `npm run db:studio` | Browse the database with Drizzle Studio |
| `npm run db:reset` | Empty and reseed a **local** database (refuses to run against anything else) |
| `npm run test:e2e` | Browser smoke test of all three flows. Needs Playwright, a running dev server and a freshly reset local database |

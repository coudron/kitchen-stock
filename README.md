# Kitchen Stock

A mobile-first web app for keeping the kitchen stocked. It has three parts:

- **Take inventory** – pick a kitchen section (Fridge, Back Fridge, Pantry...) and tap how many of each item is there. Each section can have a photo of the place itself, so whoever is counting knows which fridge or shelf is meant. Every item shows its photo, brand, size and usual store, and offers only the sensible answers (an item you keep 2 of offers None / 1 / 2).
- **Go shopping** – pick a store and get everything that is below its stock level, grouped by department in the order you walk that store. Tap items as they go in the cart, then finish the trip to mark them restocked. **One-off items**, such as the ingredients for a recipe, can be added to the list without putting them on the stock list: type or paste them one per line.
- **Stock list** – the standard list of what the house should have: items with photos, kitchen sections, stores, departments and each store's aisle order. Items open in a dialog on top of the list, so the list keeps its place. As you type an item's name, matching products from Publix's own product list appear underneath, and tapping one fills in the name and its Publix link. **Look up with AI** lists the matching products on the Publix and Whole Foods websites; tap the right one and it fills in the brand, size, department, product photo and a link to the product page at each store.

Built with Next.js (App Router), [shadcn/ui](https://ui.shadcn.com), Postgres on Neon via Drizzle ORM, Vercel Blob for photos, and the Claude API for the product lookup.

## Setup

1. **Database.** Create a project at [neon.tech](https://neon.tech) and copy the *pooled* connection string.
2. **Environment.** Copy `.env.example` to `.env.local` and set `DATABASE_URL`. Add `ANTHROPIC_API_KEY` to use the AI lookup.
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
3. In the project's **Storage** tab, create a **Blob** store. This adds `BLOB_READ_WRITE_TOKEN`, which the app uses for photos. The store can be private or public; the app works with either.
4. Add `ANTHROPIC_API_KEY` for the AI lookup.
5. Deploy. Run `npm run db:setup` once against the production database if you have not already, and `npm run db:migrate` after pulling changes that add a migration.
6. Run `npm run catalog:import` against the production database to load the store product lists that the item form suggests from. Until then the form works without suggestions.

Without a Blob token, local development saves photos to `public/uploads` instead.

> The app currently has no login. Anyone with the URL can view and change the list, so keep the URL private until access control is added.

## How it works

| Concept | Meaning |
| --- | --- |
| Stock level (`par_qty`) | How many of an item the house should have. 0 means "not stocked right now": the item stays on the stock list but is left out of inventory and shopping. |
| On hand (`on_hand`) | How many were there at the last count. Empty means never counted. |
| Needs buying | `on_hand < par_qty`. The quantity to buy is the difference. |
| Counted | The count was confirmed in the last 12 hours. Older counts are shown as "last count" and can be confirmed with one tap. |
| Inventory warning | The Shop page says so when the counts behind its lists are not current: no item counted in the last 12 hours, or only some of them. It never blocks shopping. |
| Usual store / also fine to buy at | An item appears on its usual store's list. Other stores that carry it can optionally include it with the "Also pick up items from other stores" switch. |
| Aisle order | Each store has its own ordering of departments. Shopping lists follow it. |
| One-off items | Things to buy once (`one_off_items`), added on the Shop page or on a store's list. Each is for one store or for any store. The department is taken from a stock item with the same name when there is one and can be changed by tapping the item; without one it comes last, under Other. |
| Finishing a trip | Items checked off at that store are set back to their stock level, and one-off items are deleted. Unchecked items stay on the list. |
| AI lookup | On the item form, Claude searches the websites of the stores on your list that it knows (Publix, Whole Foods) and lists up to six products the item could be, with photos where it can get them. Tap one to fill in the form; a single match is filled in straight away. Nothing is saved until you tap Save, and Undo puts the form back. Each lookup takes 10 to 30 seconds and costs somewhere around 15 to 25 cents in API usage. |
| Product catalog | A copy of each store's product list (`catalog_products`), searched as you type an item's name. `npm run catalog:import` loads or refreshes it. So far it holds Publix: about 53,600 products taken from the product addresses in Publix's public sitemap, which give the name and the product page but no brand, size or photo. A name Publix lists more than once (usually one page per size) is offered once, without a link. |
| Product pages | Links to the item on each store's website, from the product catalog or the lookup. They show on the item form and as a link icon on that store's shopping list. |

## Project layout

```
src/app            Pages (home, inventory, shop, manage) and server actions
src/app/actions.ts All data changes (server actions)
src/components     Screens' interactive parts and shadcn/ui components (components/ui)
src/db             Drizzle schema, database client and read queries
src/lib            Photo storage, image compression, AI product lookup, small helpers
drizzle            SQL migrations
scripts/seed.ts    Starter data
scripts/import-catalog.ts, catalog-sources.ts  Loads store product lists into the catalog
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
| `npm run catalog:import` | Load or refresh the store product lists (add a store's key, such as `-- publix`, to do just one). Takes about a minute |
| `npm run db:reset` | Empty and reseed a **local** database (refuses to run against anything else) |
| `npm run test:e2e` | Browser smoke test of all three flows. Needs Playwright, a running dev server and a freshly reset local database |

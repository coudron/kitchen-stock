# Kitchen Stock: project notes for Claude

@AGENTS.md

Read `README.md` for setup, the data concepts table and the command list. This file holds what the code and README do not say: what the owner wants, what has been decided, what is next, and the traps in this stack.

## What the owner wants

A household kitchen stock list and grocery shopping app. A chef comes in and verifies inventory section by section; someone then shops from the result. The owner's stated priority: **both flows must be incredibly easy**, on a phone, for someone who is not technical.

- **Inventory:** choose a kitchen section (Fridge, Back Fridge, Pantry...). Each item shows name, photo, size, brand and the grocery store it usually comes from. The app knows whether the house keeps 1, 2, 3... of an item and offers only those logical answers.
- **Shopping:** choose a store (Publix, Whole Foods...). The list is ordered by the flow through that store (all dairy, then all produce, then protein...) and items are checked off as they go in the cart.
- **One-off items:** things to buy once, such as the ingredients for a recipe, go on the shopping list without being on the stock list (the owner asked for this in December 2026).
- **Stock list:** the owner defines the standard list, per section, with photos. Items are added and edited in a dialog on top of the list (the owner asked for this: going to a separate page and back lost their place in a long list).
- **Section photos:** each kitchen section (front fridge, back fridge, pantry, theater mini fridge...) can have a photo of the place, taken on Stock list → Kitchen sections. It shows on the inventory section picker and, tappable, in the header of the count screen.

## Decisions already made with the owner

| Topic | Decision |
| --- | --- |
| Login | None for now. Anyone with the URL can edit. Owner knows; add access control later. |
| Hosting | Vercel, with Neon Postgres and Vercel Blob for photos. |
| Stores per item | One usual store, plus optional alternates ("also fine to buy at"). A store's list shows its own items; a switch pulls in alternates. |
| UI kit | shadcn/ui (https://ui.shadcn.com), neutral theme, light mode only so far. |

Choices made without asking, which the owner was told about and may change:

- A count is "current" for 12 hours (`countedRecently` in `src/db/queries.ts`, and the same interval in `markRestFullyStocked`). Older counts show as "last count" with a dashed outline and need one tap to confirm.
- Items never counted (`on_hand` null) are not on shopping lists.
- The Shop page warns when inventory has not been taken (the owner asked for this). It uses the same 12-hour rule as the inventory page, through `getInventoryStatus`, so the two always agree. So shopping the morning after an evening count shows the warning, with how long ago the last count was. Finishing a trip counts the items bought, so afterwards it can read "2 of 70 items counted".
- An item can be set to keep 0 ("not stocked right now", for out-of-season items; the owner asked for this). It stays on the stock list, greyed, and is left out of inventory screens, section progress and the home counts (`keptInStock` in `src/db/queries.ts`). Its last count is kept, so setting it back to 1 or more shows that old count as "last count" to confirm.
- Items with no usual store appear on every store's list.
- Finishing a trip sets carted items back to their stock level; it does not ask how many were bought.
- One-off items are typed or pasted one per line, amount included ("2 cans coconut milk"); there is no separate quantity. Added from the Shop page they are for any store, added from a store's list they are for that store. Finishing a trip deletes the ones in the cart; nothing keeps a history of them. The department comes from the stock list (`guessDepartment` in `src/lib/one-off.ts`): the same name, or the end of one ("milk" matches Whole Milk), and none when nothing matches or the matches disagree.
- AI lookup lists up to 6 products the item could be (`MAX_OPTIONS` in `src/lib/product-lookup.ts`) and the person taps the right one. The owner asked for the list: "bread yeast" used to come back as a single product when there are rapid rise, active dry, packets and jars. A lookup with exactly one match fills the form straight away.
- Picking a match fills the form but never saves by itself; the person checks it and taps Save, and Undo restores what was there. It overwrites name, brand, size, photo and store links, sets the department only when none is chosen, and never changes the usual store or the alternates.
- The lookup searches only the stores on the stock list whose names match a known website (`src/lib/store-sites.ts`: Publix, Whole Foods). Adding a chain means adding an entry there.
- The lookup model is `claude-opus-5-5` at low effort (`MODEL` in `src/lib/product-lookup.ts`): 10 to 30 seconds per lookup. The 15 to 25 cents per lookup measured in December 2026 was for the earlier single-result lookup and has not been measured again. The owner was told a cheaper model is an option.
- The item dialog on the stock list closes on the phone's back gesture. The "Add item" button in the header and the per-section "Add" buttons open the same dialog. The pages `/manage/items/new` and `/manage/items/[id]` still exist (inventory's empty state links to the first) and use the same form.
- The product picker on the item form (added December 2026) searches `catalog_products`, a copy of Publix's product list. Picking a product fills the name and the Publix link, with Undo. It never touches the usual store or alternates, same as the lookup. When Publix lists a name more than once (2,612 names, usually one page per size) the picker offers it once and links nothing, because nothing in the data says which page is which size.
- Seed data (`scripts/seed.ts`) is the owner's own examples: Fridge, Back Fridge, Freezer, Pantry; Publix, Whole Foods; soy sauce, mayonnaise, milk, iced coffee, non-fat milk, rice, ketchup.

## Status

- The app is live at 135kitchen.com, deployed by Vercel from `main`, on Neon and a private Vercel Blob store. Photo upload, display and delete were tested against that store on 2026-12-13.
- AI product lookup (added December 2026, changed to a pick list on 2026-12-14) was browser-tested with a real API key against a throwaway local database, with photos saved to `public/uploads`. All migrations through `0004` are applied to Neon. Whether Vercel has `ANTHROPIC_API_KEY` set has not been checked. Whether the Whole Foods photo fetch works from Vercel's servers is unknown; if it does not, the pick list shows no thumbnails for Whole Foods products.
- Product catalog (built 2026-12-14): browser-tested against a throwaway local database holding 53,590 Publix products. Migration `0003` was applied to Neon and the catalog imported there on 2026-12-14 (53,590 Publix products; a sample search used the index). The suggestions were seen working on the live site the same day. Nothing refreshes the catalog on a schedule: run `npm run catalog:import` against Neon to pick up Publix's changes.
- One-off items (built 2026-12-15): browser-tested against a throwaway local database. Migration `0004` was applied to Neon the same day, before the code was deployed: the home page and every shopping page read the new table and fail without it.
- Repository: https://github.com/coudron/kitchen-stock, branch `main`.

## Next features the owner asked for

1. **AI chat during inventory**, using Anthropic through an API key (the SDK and key are already in place for the product lookup). The owner wants to talk to it while counting: it shows an item's image, and the owner (or chef) says what is and is not in stock, and it records the counts. Natural shape: a chat panel on the inventory section screen whose tools call the existing `setOnHand` logic, stepping through the section's items one at a time. Use the latest Claude models and keep the key server-side (`ANTHROPIC_API_KEY`).
2. **Access control** (a shared PIN was the suggested simple option).

3. **Whole Foods in the product catalog.** The owner wants it later. Whole Foods publishes no product sitemap (its sitemap has 27 category pages from 2021), so it needs another route: its category pages, or the USDA Branded Foods and Open Food Facts data for 365-brand products. Adding it is a new source in `scripts/catalog-sources.ts`; the table, search and picker already work per store.

Ideas raised but not requested: catalog follow-ups (pass the picked product page to the AI lookup so it reads that exact page instead of searching; a weekly scheduled import; brand and size for Publix products), a "running low" flag for partly used items (half a bag of rice), manual shelf ordering of items inside a section (`items.sort_order` exists but nothing edits it yet), and count history.

## How the code is organised

- `src/db/schema.ts` – tables. `src/db/queries.ts` – every read. `src/app/actions.ts` – every write (server actions).
- Pages are thin server components in `src/app`; the interactive part of each screen is one client component in `src/components/{inventory,shop,manage}`.
- AI product lookup: `src/lib/product-lookup.ts` (the Claude calls and photo choice), `src/lib/store-sites.ts` (known store websites and URL checks), `src/app/api/lookup/route.ts` (returns the matches to pick from) and `src/app/api/lookup/photo/route.ts` (copies the picked product's photo into our storage), both called by the item form. Store links live in `item_store_links`, one per item and store.
- Stock list: `src/components/manage/stock-browser.tsx` holds the list and the add/edit dialog; `getStockList` returns every item with all the form needs, so the dialog opens without a request. The form itself is `ItemFormFields` in `item-form.tsx`; given `onDone` it reports back instead of navigating.
- Product catalog: `catalog_products` is keyed by `site` (a `key` in `store-sites.ts`) and the store's own product id. `scripts/catalog-sources.ts` holds one source per store and `scripts/import-catalog.ts` upserts them (`npm run catalog:import`). `searchCatalog` in `queries.ts` does the word-prefix search and `src/app/api/catalog/route.ts` serves it to the item form.
- One-off items: `one_off_items`, separate from `items`. `getShoppingList` merges both into one aisle-ordered list, told apart by `kind` (ids overlap between the two). The add and change dialogs are in `src/components/shop/one-off-items.tsx`.
- App icon: the drawing is `src/app/icon.svg` (white fridge with a check on emerald). `node scripts/make-icons.mjs` rebuilds `favicon.ico`, `apple-icon.png` and the Android icons in `public/icons` from it; `src/app/manifest.ts` lists the Android ones.
- `src/components/ui` is shadcn/ui. `src/components/manage/editable-list.tsx` is the shared add/rename/delete/reorder list used for sections, stores, departments and aisle order. Passing it `photoAction` (sections do) adds a photo to every row.

## Conventions to keep

- **Reads:** each query function starts with `await connection()` so nothing touches the database at build time. Pages stay synchronous and put the data-fetching component inside `<Suspense>` with a skeleton. `params` and `searchParams` are promises and are awaited inside that Suspense boundary too.
- **Writes:** actions validate with zod, return `ActionResult` (`{ ok: true }` or `{ ok: false, error }`) instead of throwing, and call `refresh()` so the current route re-renders. Client code shows `error` in a toast.
- **Instant taps:** count and cart taps use `useOptimistic` over the server props inside `startTransition`. Do not mirror server data into `useState`.
- **Photos:** the browser shrinks images to 1200px JPEG (`src/lib/compress-image.ts`) before posting to `/api/upload` (`uploadPhoto` in `src/lib/upload-photo.ts` does both), which keeps uploads under Vercel's request size limit. `src/lib/photos.ts` uses Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set and `public/uploads` otherwise (local development only). The owner's Blob store is **private**: photos are uploaded with `access: "private"`, saved in the database as `/api/photos/items/<uuid>.jpg`, and served by `src/app/api/photos/[...path]/route.ts`, which reads them with the token. A public store also works (the upload falls back and saves the public Blob URL).
- **Touch targets:** primary controls are 44px or taller. Inputs are forced to 16px text on touch devices so iOS does not zoom.

## Traps in this stack

- **Next.js 16 with Cache Components and Partial Prefetching** (both on in `next.config.ts`). An uncached read outside `<Suspense>` fails the build. Read the bundled docs in `node_modules/next/dist/docs/` before using an API from memory, as `AGENTS.md` says.
- **Pages stay mounted when you navigate away.** Next keeps up to 3 recent routes in the DOM, hidden, with their React state. Consequences: forms keep drafts (the item form resets itself by keying on `router.bfcacheId`), and tests or scripts that query by text can match a hidden stale page. Filter to visible elements.
- **A dialog left open when the page is left opens again on the next visit**, because the page stays mounted. `useDialogOpen` in `one-off-items.tsx` closes it on leaving.
- **`deleteItem` redirects** from the server after deleting, because re-rendering the edit page of a deleted item would show a 404. The stock list dialog passes `{ stay: true }` and gets a plain result instead.
- **Do not keep dialog state in the URL on a page that runs server actions.** The Next docs suggest `?edit=true` with `useSearchParams`. Tried here (`/manage?item=12`): a server action's refresh re-renders the page for the URL with the query, the router treats that as a different page segment, rebuilds the list, scrolls to the top and leaves the old copy mounted but hidden. The dialog state now lives in a small module-level store in `stock-browser.tsx`, with one `history.pushState(null, "")` at the same address so back closes it.
- **shadcn components were copied by hand** from the `new-york-v4` registry in the shadcn GitHub repo, because the original build environment could not reach ui.shadcn.com. `components.json` is in place, so `npx shadcn@latest add <name>` should work on a normal network. `sonner.tsx` was edited to drop the `next-themes` dependency.
- **`db:reset` only works on localhost** by design. Never point it, or the smoke test, at Neon.
- **The two store websites behave in opposite ways.** Claude's web fetch can read Publix product pages (that is where the Publix photo URL comes from) but is refused by Whole Foods. Our own server can read Whole Foods product pages (the photo comes from their schema.org metadata) but gets a bot challenge from Publix. `pageReader` in `store-sites.ts` records which is which. The lookup itself only searches: it reads Whole Foods pages from our server for the thumbnails in the pick list, and a Publix page is fetched by Claude only after a Publix-only product is picked (`saveProductPhoto`, about 8 seconds). So Publix-only matches have no thumbnail in the list. Publix product pages do not show the package size, so it comes from search results. Do not add calls to the stores' private search APIs.
- **Lookup photos are copied into storage when a match is picked**, not when the item is saved. Picking several matches, or picking and not saving, leaves unused photos behind. Nothing cleans them up yet.
- **The Publix catalog is names only.** It comes from the product addresses in Publix's sitemap, so titles have no punctuation ("Boars Head", "38 Less Sodium") and there is no brand, size or photo. 313 products have no name in their address and are skipped. The sitemap changes daily.
- **Catalog search needs its index expression to match.** `catalogDocument` in `queries.ts` and the GIN index in `schema.ts` must be the same expression, and the import runs `ANALYZE` because without statistics Postgres scans all 54k rows (260 ms instead of 4 ms locally).
- **Lookup output is untrusted.** Links are kept only if they are https on the store's own domain, and photos are downloaded only from the image hosts listed in `store-sites.ts`, then copied into our own storage so `isOwnPhotoUrl` still holds.

## Checking your work

```bash
npm run lint
npm run build
```

End-to-end smoke test (changes data, local database only; needs Playwright installed):

```bash
npm run db:reset
npm run dev
npm run test:e2e
```

No Postgres on the machine? `npx pglite-server --port=54329 --max-connections=10` (packages `@electric-sql/pglite` and `@electric-sql/pglite-socket`, installed outside the repo) gives a throwaway one; point `DATABASE_URL` at `postgresql://postgres:postgres@127.0.0.1:54329/postgres?sslmode=disable` and run `npm run db:setup`.

The AI lookup has no automated test because it calls the paid API and live store sites. Check it by hand on the item form.

`docs/screenshots/` has reference screenshots of the four main screens.

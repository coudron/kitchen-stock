# Kitchen Stock: project notes for Claude

@AGENTS.md

Read `README.md` for setup, the data concepts table and the command list. This file holds what the code and README do not say: what the owner wants, what has been decided, what is next, and the traps in this stack.

## What the owner wants

A household kitchen stock list and grocery shopping app. A chef comes in and verifies inventory section by section; someone then shops from the result. The owner's stated priority: **both flows must be incredibly easy**, on a phone, for someone who is not technical.

- **Inventory:** choose a kitchen section (Fridge, Back Fridge, Pantry...). Each item shows name, photo, size, brand and the grocery store it usually comes from. The app knows whether the house keeps 1, 2, 3... of an item and offers only those logical answers.
- **Shopping:** choose a store (Publix, Whole Foods...). The list is ordered by the flow through that store (all dairy, then all produce, then protein...) and items are checked off as they go in the cart.
- **Stock list:** the owner defines the standard list, per section, with photos.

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
- Items with no usual store appear on every store's list.
- Finishing a trip sets carted items back to their stock level; it does not ask how many were bought.
- Seed data (`scripts/seed.ts`) is the owner's own examples: Fridge, Back Fridge, Freezer, Pantry; Publix, Whole Foods; soy sauce, mayonnaise, milk, iced coffee, non-fat milk, rice, ketchup.

## Status

- Built and browser-tested against a local Postgres. **Not yet run against Neon or Vercel Blob, and not yet deployed.** The first real run should check `npm run db:setup` against Neon and a photo upload with `BLOB_READ_WRITE_TOKEN` set.
- Repository: https://github.com/coudron/kitchen-stock, branch `main`.

## Next features the owner asked for

1. **AI chat during inventory**, using Anthropic through an API key. The owner wants to talk to it while counting: it shows an item's image, and the owner (or chef) says what is and is not in stock, and it records the counts. Natural shape: a chat panel on the inventory section screen whose tools call the existing `setOnHand` logic, stepping through the section's items one at a time. Use the latest Claude models and keep the key server-side (`ANTHROPIC_API_KEY`).
2. **Access control** (a shared PIN was the suggested simple option).

Ideas raised but not requested: a "running low" flag for partly used items (half a bag of rice), manual shelf ordering of items inside a section (`items.sort_order` exists but nothing edits it yet), and count history.

## How the code is organised

- `src/db/schema.ts` – tables. `src/db/queries.ts` – every read. `src/app/actions.ts` – every write (server actions).
- Pages are thin server components in `src/app`; the interactive part of each screen is one client component in `src/components/{inventory,shop,manage}`.
- `src/components/ui` is shadcn/ui. `src/components/manage/editable-list.tsx` is the shared add/rename/delete/reorder list used for sections, stores, departments and aisle order.

## Conventions to keep

- **Reads:** each query function starts with `await connection()` so nothing touches the database at build time. Pages stay synchronous and put the data-fetching component inside `<Suspense>` with a skeleton. `params` and `searchParams` are promises and are awaited inside that Suspense boundary too.
- **Writes:** actions validate with zod, return `ActionResult` (`{ ok: true }` or `{ ok: false, error }`) instead of throwing, and call `refresh()` so the current route re-renders. Client code shows `error` in a toast.
- **Instant taps:** count and cart taps use `useOptimistic` over the server props inside `startTransition`. Do not mirror server data into `useState`.
- **Photos:** the browser shrinks images to 1200px JPEG (`src/lib/compress-image.ts`) before posting to `/api/upload`, which keeps uploads under Vercel's request size limit. `src/lib/photos.ts` uses Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set and `public/uploads` otherwise (local development only).
- **Touch targets:** primary controls are 44px or taller. Inputs are forced to 16px text on touch devices so iOS does not zoom.

## Traps in this stack

- **Next.js 16 with Cache Components and Partial Prefetching** (both on in `next.config.ts`). An uncached read outside `<Suspense>` fails the build. Read the bundled docs in `node_modules/next/dist/docs/` before using an API from memory, as `AGENTS.md` says.
- **Pages stay mounted when you navigate away.** Next keeps up to 3 recent routes in the DOM, hidden, with their React state. Consequences: forms keep drafts (the item form resets itself by keying on `router.bfcacheId`), and tests or scripts that query by text can match a hidden stale page. Filter to visible elements.
- **`deleteItem` redirects** from the server after deleting, because re-rendering the edit page of a deleted item would show a 404.
- **shadcn components were copied by hand** from the `new-york-v4` registry in the shadcn GitHub repo, because the original build environment could not reach ui.shadcn.com. `components.json` is in place, so `npx shadcn@latest add <name>` should work on a normal network. `sonner.tsx` was edited to drop the `next-themes` dependency.
- **`db:reset` only works on localhost** by design. Never point it, or the smoke test, at Neon.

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

`docs/screenshots/` has reference screenshots of the four main screens.

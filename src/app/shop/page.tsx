import { ChevronRight, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/list-skeleton";
import { PageHeader } from "@/components/page-header";
import { AddOneOffButton, OneOffList } from "@/components/shop/one-off-items";
import { Button } from "@/components/ui/button";
import { getInventoryStatus, getOneOffItems, getStoresWithNeeds } from "@/db/queries";
import { hoursAgo, plural } from "@/lib/format";
import { joinNames } from "@/lib/store-sites";

export const metadata: Metadata = { title: "Go shopping" };

export default function ShopPage() {
  return (
    <>
      <PageHeader title="Go shopping" backHref="/" backLabel="Home" />
      <div className="space-y-4 p-4">
        <p className="text-sm text-muted-foreground">
          Which store are you at? The list is sorted in the order you walk the aisles.
        </p>
        <Suspense fallback={<ListSkeleton rows={2} className="h-24" />}>
          <StoreList />
        </Suspense>
        <Suspense fallback={<ListSkeleton rows={1} className="h-24" />}>
          <OneOffSection />
        </Suspense>
      </div>
    </>
  );
}

/** Things to buy once, such as the ingredients for a recipe. */
async function OneOffSection() {
  const { items, stores, categories } = await getOneOffItems();

  return (
    <section aria-label="One-off items" className="space-y-3 pt-2">
      <h2 className="px-1 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
        One-off items
        {items.length > 0 ? (
          <span className="ml-2 text-xs font-normal normal-case">{plural(items.length, "item")}</span>
        ) : null}
      </h2>
      {items.length > 0 ? (
        <OneOffList items={items} stores={stores} categories={categories} />
      ) : (
        <p className="px-1 text-sm text-muted-foreground">
          Making a recipe? Add what you need and it joins the shopping list, just this once.
        </p>
      )}
      <AddOneOffButton stores={stores} storeId={null} label="Add one-off items" variant="outline" className="h-11 w-full" />
    </section>
  );
}

async function StoreList() {
  const [{ stores, unassigned }, inventory] = await Promise.all([getStoresWithNeeds(), getInventoryStatus()]);

  if (stores.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-8 text-center">
        <p className="font-medium">No grocery stores yet</p>
        <p className="mt-1 text-sm text-muted-foreground">Add the stores you shop at to build lists for them.</p>
        <Button asChild className="mt-4">
          <Link href="/manage/stores">Add stores</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <InventoryWarning status={inventory} />
      <ul className="space-y-3">
        {stores.map((store) => {
          const total = store.needCount + unassigned;
          return (
            <li key={store.id}>
              <Link
                href={`/shop/${store.id}`}
                className="flex items-center gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-accent/50 active:bg-accent"
              >
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-lg font-semibold">{store.name}</h2>
                  <p className="text-sm text-muted-foreground">
                    {total === 0 ? "Nothing needed" : `${plural(total, "item")} to buy`}
                    {store.cartedCount > 0 ? ` · ${store.cartedCount} in cart` : ""}
                  </p>
                  {store.alternateCount > 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Plus {store.alternateCount} usually bought elsewhere that this store also carries
                    </p>
                  ) : null}
                </div>
                {total > 0 ? (
                  <span className="flex h-8 min-w-8 items-center justify-center rounded-full bg-primary px-2 text-sm font-semibold text-primary-foreground tabular-nums">
                    {total}
                  </span>
                ) : null}
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Shopping lists come from the counts, so say so when the counts are out of
 * date or incomplete. It only warns: shopping still works.
 */
function InventoryWarning({ status }: { status: Awaited<ReturnType<typeof getInventoryStatus>> }) {
  const { total, counted, unfinished, hoursSinceCount } = status;
  if (counted === total) return null;

  const started = counted > 0;
  const named = unfinished.length > 4 ? [...unfinished.slice(0, 3), `${unfinished.length - 3} more`] : unfinished;

  return (
    <section
      aria-labelledby="inventory-warning"
      className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950"
    >
      <div className="flex gap-3">
        <TriangleAlert className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 id="inventory-warning" className="leading-snug font-semibold">
            {started ? "Inventory is not finished" : "Inventory needs to be taken"}
          </h2>
          <p className="mt-1 text-sm">
            {started
              ? `${counted} of ${plural(total, "item")} counted. Still to count: ${joinNames(named)}.`
              : hoursSinceCount === null
                ? "Nothing has been counted yet."
                : `The last count was ${hoursAgo(hoursSinceCount)}.`}{" "}
            These lists may be missing things you need.
          </p>
        </div>
      </div>
      <Button asChild variant="outline" className="mt-3 h-11 w-full border-amber-300 bg-white">
        <Link href="/inventory">{started ? "Finish inventory" : "Take inventory"}</Link>
      </Button>
    </section>
  );
}

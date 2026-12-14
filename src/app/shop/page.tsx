import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/list-skeleton";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { getStoresWithNeeds } from "@/db/queries";
import { plural } from "@/lib/format";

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
      </div>
    </>
  );
}

async function StoreList() {
  const { stores, unassigned } = await getStoresWithNeeds();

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
  );
}

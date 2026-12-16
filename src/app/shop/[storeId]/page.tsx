import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/list-skeleton";
import { PageHeader } from "@/components/page-header";
import { AddOneOffButton } from "@/components/shop/one-off-items";
import { ShoppingList } from "@/components/shop/shopping-list";
import { getShoppingList } from "@/db/queries";

export const metadata: Metadata = { title: "Shopping list" };

type Props = { params: Promise<{ storeId: string }> };

export default function StoreShoppingPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Shopping list" backHref="/shop" backLabel="All stores" />
          <div className="p-4">
            <ListSkeleton rows={6} className="h-[4.5rem]" />
          </div>
        </>
      }
    >
      <StoreList params={params} />
    </Suspense>
  );
}

async function StoreList({ params }: Props) {
  const { storeId } = await params;
  const data = await getShoppingList(storeId);
  if (!data) notFound();

  return (
    <>
      <PageHeader title={data.store.name} backHref="/shop" backLabel="All stores">
        <AddOneOffButton stores={data.stores} storeId={data.store.id} />
      </PageHeader>
      <ShoppingList store={data.store} items={data.items} stores={data.stores} categories={data.categories} />
    </>
  );
}

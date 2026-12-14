import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { reorderStoreAisles } from "@/app/actions";
import { ListSkeleton } from "@/components/list-skeleton";
import { EditableList } from "@/components/manage/editable-list";
import { PageHeader } from "@/components/page-header";
import { getStoreAisles } from "@/db/queries";

export const metadata: Metadata = { title: "Aisle order" };

type Props = { params: Promise<{ id: string }> };

export default function StoreAislesPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Aisle order" backHref="/manage/stores" backLabel="Stores and aisles" />
          <div className="p-4">
            <ListSkeleton rows={8} className="h-14" />
          </div>
        </>
      }
    >
      <Aisles params={params} />
    </Suspense>
  );
}

async function Aisles({ params }: Props) {
  const { id } = await params;
  const data = await getStoreAisles(id);
  if (!data) notFound();

  return (
    <>
      <PageHeader title={`${data.store.name} aisle order`} backHref="/manage/stores" backLabel="Stores and aisles" />
      <div className="space-y-4 p-4">
        <p className="text-sm text-muted-foreground">
          Arrange the departments in the order you reach them walking through {data.store.name}. The shopping list
          for this store follows this order from top to bottom.
        </p>
        <EditableList
          noun="department"
          entries={data.aisles.map((aisle) => ({ id: aisle.id, name: aisle.name }))}
          reorderAction={reorderStoreAisles.bind(null, data.store.id)}
        />
      </div>
    </>
  );
}

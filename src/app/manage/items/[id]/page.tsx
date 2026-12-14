import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/list-skeleton";
import { ItemForm } from "@/components/manage/item-form";
import { PageHeader } from "@/components/page-header";
import { getItemFormData } from "@/db/queries";

export const metadata: Metadata = { title: "Edit item" };

type Props = { params: Promise<{ id: string }> };

export default function EditItemPage({ params }: Props) {
  return (
    <>
      <PageHeader title="Edit item" backHref="/manage" backLabel="Stock list" />
      <div className="p-4">
        <Suspense fallback={<ListSkeleton rows={5} className="h-16" />}>
          <EditItemForm params={params} />
        </Suspense>
      </div>
    </>
  );
}

async function EditItemForm({ params }: Props) {
  const { id } = await params;
  const data = await getItemFormData(id);
  if (!data?.item) notFound();

  return (
    <ItemForm
      item={data.item}
      defaultSectionId={null}
      sections={data.sections}
      stores={data.stores}
      categories={data.categories}
    />
  );
}

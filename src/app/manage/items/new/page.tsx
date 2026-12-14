import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/list-skeleton";
import { ItemForm } from "@/components/manage/item-form";
import { PageHeader } from "@/components/page-header";
import { getItemFormData } from "@/db/queries";

export const metadata: Metadata = { title: "Add item" };

type Props = { searchParams: Promise<{ section?: string }> };

export default function NewItemPage({ searchParams }: Props) {
  return (
    <>
      <PageHeader title="Add item" backHref="/manage" backLabel="Stock list" />
      <div className="p-4">
        <Suspense fallback={<ListSkeleton rows={5} className="h-16" />}>
          <NewItemForm searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function NewItemForm({ searchParams }: Props) {
  const { section } = await searchParams;
  const data = (await getItemFormData())!;
  const requested = Number(section);
  const defaultSectionId = data.sections.some((s) => s.id === requested) ? requested : null;

  return (
    <ItemForm
      item={null}
      defaultSectionId={defaultSectionId}
      sections={data.sections}
      stores={data.stores}
      categories={data.categories}
    />
  );
}
